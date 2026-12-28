import { AppError } from "./errors";
import { IMAGE_HELP, MAX_IMAGE_BYTES, type ImageType } from "./fields";

/** 拡張子や申告された形式は信用せず、ファイル先頭のバイト列で判定する。 */
function detectType(b: Buffer): ImageType | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function readImage(value: FormDataEntryValue | null): Promise<{ data: Buffer; type: ImageType }> {
  if (!(value instanceof File) || value.size === 0) throw new AppError(400, "名刺画像を選択してください");
  if (value.size > MAX_IMAGE_BYTES) throw new AppError(400, `画像が大きすぎます(対応: ${IMAGE_HELP})`);
  const data = Buffer.from(await value.arrayBuffer());
  const type = detectType(data);
  if (!type) throw new AppError(400, `対応していない画像形式です(対応: ${IMAGE_HELP})`);
  return { data, type };
}
