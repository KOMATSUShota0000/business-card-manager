export const FIELDS = [
  { key: "name", label: "氏名" },
  { key: "company", label: "会社名" },
  { key: "department", label: "部署" },
  { key: "title", label: "役職" },
  { key: "email", label: "メールアドレス" },
  { key: "phone", label: "電話番号" },
  { key: "address", label: "住所" },
  { key: "website", label: "Webサイト" },
] as const;

export type FieldKey = (typeof FIELDS)[number]["key"];
export type CardFields = Record<FieldKey, string>;

export const EMPTY_FIELDS = Object.fromEntries(
  FIELDS.map((f) => [f.key, ""]),
) as CardFields;

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
export const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;
export const IMAGE_HELP = "PNG・JPEG・WebP、3.5MBまで";
