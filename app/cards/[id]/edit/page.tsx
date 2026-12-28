import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { requirePageUser } from "@/lib/auth";
import { canEdit, getCard } from "@/lib/cards";
import { getDb } from "@/lib/db";
import { FIELDS, type CardFields } from "@/lib/fields";
import { EditCard } from "./edit-card";

export default async function EditCardPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const card = getCard(getDb(), user, Number((await params).id));
  if (!card || !canEdit(user, card)) notFound();
  const fields = Object.fromEntries(FIELDS.map(({ key }) => [key, card[key]])) as CardFields;
  return (
    <Shell user={user}>
      <h1>名刺を編集</h1>
      <EditCard id={card.id} initial={fields} />
    </Shell>
  );
}
