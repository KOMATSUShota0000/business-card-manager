import { api } from "@/lib/api";
import { requireApiUser } from "@/lib/auth";
import { getCardImage } from "@/lib/cards";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";

export const GET = api(async (_request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const image = getCardImage(getDb(), user, Number((await params).id));
  // 権限がない場合も「存在しない」と同じ応答にし、IDの有無を知らせない
  if (!image) throw new AppError(404, "画像が見つかりません");
  return new Response(image.data, {
    headers: {
      "Content-Type": image.type,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
