/**
 * ビルド済みアプリを一時DBで起動し、HTTP越しに通し確認する(実際のデータには触れない)。
 * AIのキーは空にして、読み取り失敗時の案内も確かめる。事前に npm run build が必要。
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const PORT = "3199";
const BASE = `http://localhost:${PORT}`;
const PASSWORD = "check-password";
const dataDir = mkdtempSync(path.join(tmpdir(), "cards-check-"));
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function start() {
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT], {
    env: { ...process.env, DATA_DIR: dataDir, ADMIN_EMAIL: "admin@check.example", ADMIN_PASSWORD: PASSWORD, OPENAI_API_KEY: "" },
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${BASE}/login`).then((r) => r.ok, () => false)) return server;
    await new Promise((r) => setTimeout(r, 250));
  }
  server.kill();
  throw new Error("サーバーが起動しませんでした");
}
async function stop(server: Awaited<ReturnType<typeof start>>) {
  const exited = new Promise((r) => server.once("exit", r));
  server.kill();
  await exited;
}

class Client {
  cookie = "";
  request(url: string, method = "GET", body?: FormData | object, headers: Record<string, string> = {}) {
    const form = body instanceof FormData;
    return fetch(BASE + url, {
      method,
      redirect: "manual",
      headers: { cookie: this.cookie, ...(body && !form ? { "content-type": "application/json" } : {}), ...headers },
      body: form ? body : body && JSON.stringify(body),
    });
  }
  async login(email: string, password = PASSWORD) {
    const res = await this.request("/api/login", "POST", { email, password });
    this.cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
    return res.status;
  }
  async card(fields: Record<string, string>, image: Buffer = png) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    form.set("image", new File([new Uint8Array(image)], "card.png", { type: "image/png" }));
    return this.request("/api/cards", "POST", form);
  }
  async sees(id: number) {
    const image = (await this.request(`/api/cards/${id}/image`)).status;
    const page = (await this.request(`/cards/${id}`)).status;
    assert.equal(image, page, "詳細と画像で権限の判定が同じこと");
    return image === 200;
  }
}
const ok = (label: string) => console.log(`✔ ${label}`);

let server = await start();
try {
  const admin = new Client(), alice = new Client(), bob = new Client(), guest = new Client();

  assert.equal(await guest.login("nobody@check.example"), 401);
  assert.equal(await admin.login("admin@check.example"), 200);
  for (const name of ["alice", "bob"]) {
    const body = { email: `${name}@check.example`, password: PASSWORD, role: "admin" };
    assert.equal((await admin.request("/api/users", "POST", body)).status, 201);
  }
  assert.equal(await alice.login("alice@check.example"), 200);
  assert.equal(await bob.login("bob@check.example"), 200);
  ok("登録済みの利用者だけがログインできる");

  const res = await bob.card({ name: "確認 一郎", company: "確認X社", department: "営業部", created_by: "1" });
  assert.equal(res.status, 201);
  const { id } = await res.json();
  const other = (await (await bob.card({ name: "確認 一郎", company: "確認Y社", department: "営業部" })).json()).id;
  const list = await (await admin.request("/")).text();
  assert.ok(list.includes("bob@check.example"));
  ok("登録者はログイン中の利用者になり、偽装した値は無視される");

  assert.equal((await guest.request("/")).status, 307);
  assert.equal((await guest.request(`/api/cards/${id}/image`)).status, 401);
  assert.equal((await guest.card({ name: "x" })).status, 401);
  assert.equal(await alice.sees(id), false);
  assert.ok(!(await (await alice.request(`/?q=${encodeURIComponent("確認")}`)).text()).includes("確認Y社"));
  assert.equal(await bob.sees(id), true);
  assert.equal(await admin.sees(id), true);
  ok("未ログイン・権限なしでは、一覧・検索・詳細・画像を取得できない");

  assert.equal((await alice.request("/admin")).status, 404);
  assert.equal((await alice.request("/api/users", "POST", { email: "c@check.example", password: PASSWORD })).status, 403);
  assert.equal((await alice.request("/api/grants", "POST", { userId: 2, kind: "company", targetId: 1 })).status, 403);
  assert.equal((await alice.request("/api/grants/1", "DELETE")).status, 403);
  ok("roleの偽装や、一般利用者による利用者追加・許可の変更はできない");

  const grant = { userId: 2, kind: "department", targetId: 1 };
  assert.equal((await admin.request("/api/grants", "POST", grant, { origin: "http://evil.example" })).status, 403);
  assert.equal((await admin.request("/api/grants", "POST", grant)).status, 201);
  const adminPage = await admin.request("/admin");
  assert.equal(adminPage.status, 200);
  assert.ok((await adminPage.text()).includes("確認X社 / 営業部"));
  assert.equal(await alice.sees(id), true);
  assert.equal(await alice.sees(other), false);
  ok("管理画面に許可が表示され、部署の許可で名刺が見えるようになり、別会社の同名部署は見えない");

  assert.equal((await bob.card({ name: "" })).status, 400);
  assert.equal((await bob.card({ name: "x" }, Buffer.from("not an image"))).status, 400);
  const form = new FormData();
  form.set("image", new File([png], "card.png"));
  const failed = await bob.request("/api/extract", "POST", form);
  assert.equal(failed.status, 503);
  assert.match((await failed.json()).error, /手入力/);
  ok("氏名なし・画像以外・AIの失敗が、案内付きのエラーになる");

  await stop(server);
  server = await start();
  assert.equal(await alice.sees(id), true);
  assert.equal(await alice.sees(other), false);
  const image = Buffer.from(await (await alice.request(`/api/cards/${id}/image`)).arrayBuffer());
  assert.ok(image.equals(png));
  ok("再起動後も、名刺・画像・許可・ログインが残る");

  const edited = { name: "確認 二郎", company: "確認X社", department: "営業部", created_by: "1" };
  assert.equal((await alice.request(`/api/cards/${id}`, "PUT", edited)).status, 403);
  assert.equal((await alice.request(`/api/cards/${id}`, "DELETE")).status, 403);
  assert.equal((await alice.request(`/cards/${id}/edit`)).status, 404);
  assert.equal((await alice.request(`/api/cards/${other}`, "DELETE")).status, 404);
  assert.equal((await guest.request(`/api/cards/${id}`, "DELETE")).status, 401);
  assert.equal((await bob.request(`/cards/${id}/edit`)).status, 200);
  assert.equal((await bob.request(`/api/cards/${id}`, "PUT", edited)).status, 200);
  const detail = await (await bob.request(`/cards/${id}`)).text();
  assert.ok(detail.includes("確認 二郎") && detail.includes("bob@check.example"));
  assert.equal((await bob.request(`/api/cards/${other}`, "DELETE")).status, 200);
  assert.equal(await admin.sees(other), false);
  ok("登録者は編集・削除でき、閲覧許可だけの利用者と未ログインではできない");

  assert.equal((await admin.request("/api/grants/1", "DELETE")).status, 200);
  assert.equal(await alice.sees(id), false);
  const old = alice.cookie;
  await alice.request("/api/logout", "POST");
  alice.cookie = old;
  assert.equal((await alice.request("/")).status, 307);
  ok("許可の解除とログアウトが、すぐに反映される");

  const reset = { password: "new-check-password" };
  assert.equal((await bob.request("/api/users/3/password", "PUT", reset)).status, 403);
  assert.equal((await admin.request("/api/users/3/password", "PUT", reset)).status, 200);
  assert.equal((await bob.request("/")).status, 307);
  assert.equal(await bob.login("bob@check.example"), 401);
  assert.equal(await bob.login("bob@check.example", reset.password), 200);
  ok("パスワードの再設定はadminだけができ、古いパスワードとログインは無効になる");
} finally {
  await stop(server);
  rmSync(dataDir, { recursive: true, force: true });
}
