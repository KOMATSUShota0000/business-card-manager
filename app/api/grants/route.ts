import { api, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { addGrant, type GrantKind } from "@/lib/grants";

export const POST = api(async (request) => {
  const actor = await requireApiUser();
  const { userId, kind, targetId } = await readJson(request);
  addGrant(getDb(), actor, Number(userId), kind as GrantKind, Number(targetId));
  return Response.json({ ok: true }, { status: 201 });
});
