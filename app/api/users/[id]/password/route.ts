import { api, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resetPassword } from "@/lib/users";

export const PUT = api(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiUser();
  const { password } = await readJson(request);
  resetPassword(getDb(), actor, Number((await params).id), String(password ?? ""));
  return Response.json({ ok: true });
});
