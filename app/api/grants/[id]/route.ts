import { api } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { removeGrant } from "@/lib/grants";

export const DELETE = api(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  removeGrant(getDb(), await requireApiUser(), Number((await params).id));
  return Response.json({ ok: true });
});
