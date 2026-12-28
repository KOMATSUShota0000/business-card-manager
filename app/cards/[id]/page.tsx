import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { requirePageUser } from "@/lib/auth";
import { canEdit, getCard } from "@/lib/cards";
import { getDb } from "@/lib/db";
import { FIELDS, type FieldKey } from "@/lib/fields";
import { DeleteCard } from "./delete-card";

function linkFor(key: FieldKey, value: string): string | null {
  if (key === "email") return `mailto:${value}`;
  if (key === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
  if (key === "website") return /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return null;
}

export default async function CardPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const card = getCard(getDb(), user, Number((await params).id));
  if (!card) notFound();
  return (
    <Shell user={user}>
      <Link href="/">← 名刺一覧</Link>
      <div className="row between">
        <h1>{card.name}</h1>
        {canEdit(user, card) && (
          <div className="row">
            <Link className="button" href={`/cards/${card.id}/edit`}>編集</Link>
            <DeleteCard id={card.id} name={card.name} />
          </div>
        )}
      </div>
      <div className="split">
        <img className="card-image" src={`/api/cards/${card.id}/image`} alt={`${card.name}の名刺`} />
        <dl className="panel">
          {FIELDS.map(({ key, label }) => {
            const value = card[key];
            const href = value && linkFor(key, value);
            return (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{href ? <a href={href} target={key === "website" ? "_blank" : undefined} rel="noreferrer">{value}</a> : value || <span className="muted">記載なし</span>}</dd>
              </div>
            );
          })}
          <div><dt>登録者</dt><dd>{card.created_by_email}</dd></div>
          <div><dt>登録日時</dt><dd>{new Date(`${card.created_at.replace(" ", "T")}Z`).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</dd></div>
        </dl>
      </div>
    </Shell>
  );
}
