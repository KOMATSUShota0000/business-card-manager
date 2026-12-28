import { api, readForm } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { extractCard } from "@/lib/extract";
import { readImage } from "@/lib/image";

export const POST = api(async (request) => {
  await requireApiUser();
  const form = await readForm(request);
  return Response.json({ fields: await extractCard(await readImage(form.get("image"))) });
});
