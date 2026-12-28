import { AppError } from "./errors";

type Handler<C> = (request: Request, context: C) => Promise<Response>;

/** 全APIの共通処理。別サイトからの更新要求を拒み、想定外のエラーは詳細を隠して返す。 */
export function api<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      const origin = request.headers.get("origin");
      if (request.method !== "GET" && origin && new URL(origin).host !== request.headers.get("host")) {
        throw new AppError(403, "不正な送信元からの要求です");
      }
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AppError) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      return Response.json({ error: "処理に失敗しました。時間をおいてやり直してください" }, { status: 500 });
    }
  };
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") throw new AppError(400, "入力内容が正しくありません");
  return body;
}

export async function readForm(request: Request): Promise<FormData> {
  return request.formData().catch(() => {
    throw new AppError(400, "送信内容を読み取れませんでした");
  });
}
