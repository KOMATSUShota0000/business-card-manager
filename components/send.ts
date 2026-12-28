/** APIを呼び、失敗時は画面に出せる日本語メッセージのErrorを投げる。 */
export async function send<T = unknown>(url: string, method: string, body?: FormData | object): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(url, {
    method,
    headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
    body: isForm ? body : body && JSON.stringify(body),
  }).catch(() => {
    throw new Error("サーバーに接続できませんでした。通信状態を確認してやり直してください");
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "処理に失敗しました。やり直してください");
  return data as T;
}
