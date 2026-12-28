import { api, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { addUser } from "@/lib/users";

export const POST = api(async (request) => {
  const actor = await requireApiUser();
  const { email, password } = await readJson(request);
  addUser(getDb(), actor, String(email ?? ""), String(password ?? ""));
  return Response.json({ ok: true }, { status: 201 });
});
