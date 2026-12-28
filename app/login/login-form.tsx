"use client";
import { useState, type FormEvent } from "react";
import { send } from "@/components/send";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await send("/api/login", "POST", values);
      location.assign("/");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="panel stack" method="post" onSubmit={submit}>
        <h1>名刺管理</h1>
        <label>メールアドレス<input name="email" type="email" autoComplete="username" required autoFocus /></label>
        <label>パスワード<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "確認中…" : "ログイン"}</button>
        <p className="muted">アカウントは管理者が追加します。</p>
      </form>
    </main>
  );
}
