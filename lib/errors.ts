/** 利用者にそのまま見せてよいメッセージを持つエラー。 */
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
