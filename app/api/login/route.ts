import { api, readJson } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { login } from "@/lib/users";

export const POST = api(async (request) => {
  const { email, password } = await readJson(request);
  await setSessionCookie(login(getDb(), String(email ?? ""), String(password ?? "")));
  return Response.json({ ok: true });
});
