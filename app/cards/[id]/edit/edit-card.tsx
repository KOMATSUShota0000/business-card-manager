"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { send } from "@/components/send";
import { FIELDS, type CardFields } from "@/lib/fields";

export function EditCard({ id, initial }: { id: number; initial: CardFields }) {
  const router = useRouter();
  const [fields, setFields] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await send(`/api/cards/${id}`, "PUT", fields);
      router.replace(`/cards/${id}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="split">
      <img className="card-image" src={`/api/cards/${id}/image`} alt="登録した名刺" />
      <form className="panel stack" onSubmit={save}>
        {FIELDS.map(({ key, label }) => (
          <label key={key}>
            <span>{label}{key === "name" && <em>必須</em>}</span>
            <input
              value={fields[key]}
              required={key === "name"}
              maxLength={500}
              onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
            />
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "保存中…" : "変更を保存"}</button>
        <Link href={`/cards/${id}`}>編集をやめる</Link>
      </form>
    </div>
  );
}
