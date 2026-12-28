/**
 * 照合・検索用のキーを作る。全角/半角、大文字/小文字、空白の違いだけを吸収する。
 * 「株式会社」の前後や有無は別法人の可能性があるため、同一視しない。
 */
export function toKey(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\(株\)/g, "株式会社")
    .replace(/\s+/g, "");
}

/** 検索語を空白で区切り、それぞれをキーにする(すべて一致で絞り込む)。 */
export function toSearchTerms(query: string): string[] {
  return query.normalize("NFKC").split(/\s+/).map(toKey).filter(Boolean);
}
