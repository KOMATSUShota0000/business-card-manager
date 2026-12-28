import { api, readForm } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { createCard } from "@/lib/cards";
import { getDb } from "@/lib/db";
import { FIELDS, type CardFields } from "@/lib/fields";
import { readImage } from "@/lib/image";

export const POST = api(async (request) => {
  // 登録者は常にログイン中の利用者。送信データからは受け取らない。
  const user = await requireApiUser();
  const form = await readForm(request);
  const image = await readImage(form.get("image"));
  const fields = Object.fromEntries(FIELDS.map(({ key }) => [key, String(form.get(key) ?? "")])) as CardFields;
  return Response.json({ id: createCard(getDb(), user, fields, image) }, { status: 201 });
});
