import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { createCard, deleteCard, getCard, getCardImage, listCards, updateCard } from "../lib/cards";
import { openDb } from "../lib/db";
import { EMPTY_FIELDS, type CardFields } from "../lib/fields";
import { addGrant, listGrants, listTargets, removeGrant, type GrantKind } from "../lib/grants";
import { addUser, ensureInitialAdmin, listUsers, login, logout, resetPassword, userFromToken, type User } from "../lib/users";

const PASSWORD = "test-password";
const image = { data: Buffer.from("image"), type: "image/png" as const };
let db: DatabaseSync;
let admin: User, alice: User, bob: User;

const add = (user: User, fields: Partial<CardFields>) => createCard(db, user, { ...EMPTY_FIELDS, ...fields }, image);
const ids = (user: User, query = "") => listCards(db, user, query).map((c) => c.id).sort((a, b) => a - b);
const grant = (user: User, kind: GrantKind, label: string) => {
  const matches = listTargets(db, admin).filter((t) => t.kind === kind && t.label.includes(label));
  assert.equal(matches.length, 1, `対象が1件に決まること: ${label}`);
  addGrant(db, admin, user.id, kind, matches[0].id);
};

beforeEach(() => {
  db = openDb(":memory:");
  ensureInitialAdmin(db, "admin@test.example", PASSWORD);
  admin = userFromToken(db, login(db, "admin@test.example", PASSWORD))!;
  addUser(db, admin, "alice@test.example", PASSWORD);
  addUser(db, admin, "bob@test.example", PASSWORD);
  [, alice, bob] = listUsers(db, admin);
});

test("登録済みの本人だけがログインでき、ログアウト後は識別されない", () => {
  assert.throws(() => login(db, "nobody@test.example", PASSWORD), /違います/);
  assert.throws(() => login(db, "alice@test.example", "wrong-password"), /違います/);
  const token = login(db, " Alice@test.example ", PASSWORD);
  assert.equal(userFromToken(db, token)?.id, alice.id);
  logout(db, token);
  assert.equal(userFromToken(db, token), null);
  assert.equal(userFromToken(db, undefined), null);
});

test("許可がなければ自分の名刺だけ、adminはすべて閲覧できる", () => {
  const a = add(alice, { name: "甲" });
  const b = add(bob, { name: "乙" });
  assert.deepEqual(ids(alice), [a]);
  assert.deepEqual(ids(admin), [a, b]);
  assert.equal(getCard(db, alice, b), null);
  assert.equal(getCardImage(db, alice, b), null);
  assert.ok(getCardImage(db, bob, b));
  assert.deepEqual(ids(alice, "乙"), []);
});

test("企業の許可は、その企業だけに効く", () => {
  const x = add(bob, { name: "甲", company: "X社", department: "営業部" });
  add(bob, { name: "乙", company: "Y社", department: "営業部" });
  add(bob, { name: "丙" });
  grant(alice, "company", "X社");
  assert.deepEqual(ids(alice), [x]);
});

test("部署の許可は、別企業の同名部署や同じ企業の別部署に広がらない", () => {
  const x = add(bob, { name: "甲", company: "X社", department: "営業部" });
  add(bob, { name: "乙", company: "Y社", department: "営業部" });
  add(bob, { name: "丙", company: "X社", department: "開発部" });
  add(bob, { name: "丁", department: "営業部" });
  grant(alice, "department", "X社 / 営業部");
  assert.deepEqual(ids(alice), [x]);
});

test("人物の許可は、同姓同名の別人に広がらない", () => {
  const target = add(bob, { name: "山田 一", company: "X社", email: "a@x.example" });
  add(bob, { name: "山田 一", company: "Y社", email: "a@y.example" });
  add(bob, { name: "山田 一", company: "X社", email: "b@x.example" });
  add(bob, { name: "山田 一", company: "X社" });
  grant(alice, "person", "a@x.example");
  assert.deepEqual(ids(alice), [target]);
  const renewed = add(admin, { name: "山田一", company: "Ｘ社", email: "A@x.example", title: "部長" });
  assert.deepEqual(ids(alice), [target, renewed], "同じ人物の新しい名刺は見える");
});

test("許可を解除しても、別の許可や登録者としての権限は残る", () => {
  const own = add(alice, { name: "甲", company: "X社", department: "営業部" });
  const other = add(bob, { name: "乙", company: "X社", department: "営業部" });
  grant(alice, "company", "X社");
  grant(alice, "department", "X社 / 営業部");
  const [first, second] = listGrants(db, admin);
  removeGrant(db, admin, first.id);
  assert.deepEqual(ids(alice), [own, other]);
  removeGrant(db, admin, second.id);
  assert.deepEqual(ids(alice), [own]);
});

test("一般利用者は、利用者追加・許可の確認・付与・解除ができない", () => {
  assert.throws(() => addUser(db, alice, "c@test.example", PASSWORD), /管理者だけ/);
  assert.throws(() => listUsers(db, alice), /管理者だけ/);
  assert.throws(() => listGrants(db, alice), /管理者だけ/);
  assert.throws(() => addGrant(db, alice, alice.id, "company", 1), /管理者だけ/);
  assert.throws(() => removeGrant(db, alice, 1), /管理者だけ/);
});

test("検索は空白・全角半角・大文字小文字の違いを吸収する", () => {
  const a = add(alice, { name: "山田 一", company: "テスト商事" });
  const b = add(alice, { name: "Sam Test", company: "Test Global Inc." });
  assert.deepEqual(ids(alice, "山田一"), [a]);
  assert.deepEqual(ids(alice, "ﾃｽﾄ"), [a]);
  assert.deepEqual(ids(alice, "ＧＬＯＢＡＬ sam"), [b]);
  assert.deepEqual(ids(alice, "%"), []);
});

test("編集・削除できるのは登録者とadminだけで、閲覧許可ではできない", () => {
  const id = add(bob, { name: "甲", company: "X社" });
  const next = { ...EMPTY_FIELDS, name: "乙", company: "X社" };
  assert.throws(() => updateCard(db, alice, id, next), /見つかりません/);
  assert.throws(() => deleteCard(db, alice, id), /見つかりません/);
  grant(alice, "company", "X社");
  assert.throws(() => updateCard(db, alice, id, next), /本人と管理者だけ/);
  assert.throws(() => deleteCard(db, alice, id), /本人と管理者だけ/);
  assert.throws(() => updateCard(db, bob, id, { ...next, name: " " }), /氏名/);
  updateCard(db, bob, id, next);
  assert.deepEqual(ids(bob, "乙"), [id]);
  assert.deepEqual(ids(bob, "甲"), []);
  updateCard(db, admin, id, { ...next, name: "丙" });
  assert.equal(getCard(db, bob, id)?.name, "丙");
  deleteCard(db, admin, id);
  assert.deepEqual(ids(admin), []);
});

test("編集すると、閲覧許可は編集後の会社・部署・人物に従う", () => {
  const id = add(bob, { name: "甲", company: "X社", department: "営業部" });
  const stay = add(bob, { name: "乙", company: "X社", department: "営業部" });
  grant(alice, "department", "X社 / 営業部");
  updateCard(db, bob, id, { ...EMPTY_FIELDS, name: "甲", company: "Y社", department: "営業部" });
  assert.deepEqual(ids(alice), [stay]);
  grant(alice, "person", "甲(Y社");
  updateCard(db, bob, id, { ...EMPTY_FIELDS, name: "甲", company: "Y社", title: "部長" });
  assert.deepEqual(ids(alice), [id, stay], "役職や部署を直しても人物の許可は残る");
});

test("最後の名刺を削除すると、その対象への許可も消える", () => {
  const id = add(bob, { name: "甲", company: "X社", department: "営業部" });
  const keep = add(bob, { name: "乙", company: "Y社" });
  for (const [kind, label] of [["company", "X社"], ["department", "X社"], ["person", "甲"], ["company", "Y社"]] as const) {
    grant(alice, kind, label);
  }
  deleteCard(db, bob, id);
  assert.deepEqual(listGrants(db, admin).map((g) => g.label), ["Y社"]);
  add(bob, { name: "丙", company: "Z社", department: "営業部" });
  assert.deepEqual(ids(alice), [keep], "消えたIDが再利用されても許可は広がらない");
});

test("氏名は必須、ほかは空欄でも登録できる", () => {
  assert.throws(() => add(alice, { name: "  ", company: "X社" }), /氏名/);
  assert.ok(add(alice, { name: "甲" }));
  assert.deepEqual(listTargets(db, admin).filter((t) => t.kind === "company"), []);
});

test("パスワードの再設定はadminだけができ、古いパスワードとログインは無効になる", () => {
  const token = login(db, "alice@test.example", PASSWORD);
  const bobToken = login(db, "bob@test.example", PASSWORD);
  assert.throws(() => resetPassword(db, bob, alice.id, "new-password"), { status: 403 });
  assert.throws(() => resetPassword(db, admin, alice.id, "short"), { status: 400 });
  assert.throws(() => resetPassword(db, admin, admin.id, "new-password"), { status: 404 });
  assert.equal(userFromToken(db, token)?.id, alice.id);

  resetPassword(db, admin, alice.id, "new-password");
  assert.equal(userFromToken(db, token), null);
  assert.equal(userFromToken(db, bobToken)?.id, bob.id);
  assert.throws(() => login(db, "alice@test.example", PASSWORD), { status: 401 });
  assert.ok(login(db, "alice@test.example", "new-password"));
});
