"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { send } from "@/components/send";
import type { Grant, GrantKind, GrantTarget } from "@/lib/grants";

const KIND_LABELS: Record<GrantKind, string> = { company: "企業", department: "部署", person: "人物" };

function useAction() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      await action();
      router.refresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, error, busy };
}

export function AddUser() {
  const { run, error, busy } = useAction();
  const [added, setAdded] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setAdded("");
    if (await run(() => send("/api/users", "POST", values))) {
      setAdded(String(values.email));
      form.reset();
    }
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>一般利用者を追加</h2>
      <div className="row">
        <label>メールアドレス<input name="email" type="email" autoComplete="off" required /></label>
        <label>初期パスワード(8文字以上)<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
        <button disabled={busy}>追加</button>
      </div>
      {added && <p role="status">{added} を追加しました。初期パスワードを本人に伝えてください。</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

export function ResetPassword({ userId, email }: { userId: number; email: string }) {
  const { run, error, busy } = useAction();
  const [done, setDone] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setDone(false);
    if (await run(() => send(`/api/users/${userId}/password`, "PUT", values))) {
      setDone(true);
      form.reset();
    }
  }
  return (
    <details>
      <summary>パスワードを再設定</summary>
      <form className="row" onSubmit={submit}>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required placeholder="新しいパスワード(8文字以上)" aria-label={`${email}の新しいパスワード`} />
        <button disabled={busy}>再設定</button>
      </form>
      {done && <p role="status">再設定しました。新しいパスワードを本人に伝えてください。ログイン中だった場合は、ログインし直しが必要です。</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </details>
  );
}

export function UserGrants(props: { userId: number; email: string; grants: Grant[]; targets: GrantTarget[] }) {
  const { userId, email, grants, targets } = props;
  const { run, error, busy } = useAction();
  const [kind, setKind] = useState<GrantKind>("company");
  const [targetId, setTargetId] = useState("");
  const granted = new Set(grants.map((g) => `${g.kind}:${g.label}`));
  const options = targets.filter((t) => t.kind === kind && !granted.has(`${t.kind}:${t.label}`));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => send("/api/grants", "POST", { userId, kind, targetId: Number(targetId) }))) setTargetId("");
  }
  return (
    <>
      {grants.length === 0 ? (
        <p className="muted">追加の許可はありません(本人が登録した名刺だけを閲覧できます)。</p>
      ) : (
        <ul className="grants">
          {grants.map((g) => (
            <li key={g.id}>
              <span className="badge">{KIND_LABELS[g.kind]}</span> {g.label}
              <button className="link" disabled={busy} aria-label={`${g.label}の許可を解除`} onClick={() => run(() => send(`/api/grants/${g.id}`, "DELETE"))}>解除</button>
            </li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={submit}>
        <select aria-label={`${email}への許可の単位`} value={kind} onChange={(e) => { setKind(e.target.value as GrantKind); setTargetId(""); }}>
          {Object.entries(KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label={`${email}への許可の対象`} value={targetId} required onChange={(e) => setTargetId(e.target.value)}>
          <option value="">{options.length ? "対象を選択" : "選べる対象がありません"}</option>
          {options.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <button disabled={busy || !targetId}>許可を付与</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
