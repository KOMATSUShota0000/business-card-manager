import { api } from "@/lib/api";
import { sessionToken, setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logout } from "@/lib/users";

export const POST = api(async () => {
  const token = await sessionToken();
  if (token) logout(getDb(), token);
  await setSessionCookie(null);
  return Response.json({ ok: true });
});
