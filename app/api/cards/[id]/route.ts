import { api, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { deleteCard, updateCard } from "@/lib/cards";
import { getDb } from "@/lib/db";
import { FIELDS, type CardFields } from "@/lib/fields";

type Context = { params: Promise<{ id: string }> };

export const PUT = api(async (request, { params }: Context) => {
  const user = await requireApiUser();
  const body = await readJson(request);
  const fields = Object.fromEntries(FIELDS.map(({ key }) => [key, String(body[key] ?? "")])) as CardFields;
  updateCard(getDb(), user, Number((await params).id), fields);
  return Response.json({ ok: true });
});

export const DELETE = api(async (_request, { params }: Context) => {
  deleteCard(getDb(), await requireApiUser(), Number((await params).id));
  return Response.json({ ok: true });
});
