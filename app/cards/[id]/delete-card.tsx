"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/components/send";

export function DeleteCard({ id, name }: { id: number; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!window.confirm(`「${name}」の名刺を削除します。元に戻せません。よろしいですか?`)) return;
    setBusy(true);
    setError("");
    try {
      await send(`/api/cards/${id}`, "DELETE");
      router.replace("/");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <button className="danger" disabled={busy} onClick={remove}>{busy ? "削除中…" : "削除"}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
