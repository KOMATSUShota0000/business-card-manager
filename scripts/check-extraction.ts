/** samples/ の画像をAIで読み取り、samples/expected.json の期待値と項目ごとに比べる。 */
import { readFileSync } from "node:fs";
import { extractCard } from "../lib/extract";
import { FIELDS, type CardFields } from "../lib/fields";
import { readImage } from "../lib/image";

const expected = JSON.parse(readFileSync("samples/expected.json", "utf8")) as Record<string, CardFields>;
let failed = 0;
await Promise.all(
  Object.entries(expected).map(async ([file, want]) => {
    const startedAt = Date.now();
    try {
      const got = await extractCard(await readImage(new File([readFileSync(`samples/${file}`)], file)));
      const wrong = FIELDS.filter(({ key }) => got[key].normalize("NFKC") !== want[key].normalize("NFKC"));
      failed += wrong.length;
      console.log(`${file}: ${FIELDS.length - wrong.length}/${FIELDS.length}項目 一致 (${((Date.now() - startedAt) / 1000).toFixed(1)}秒)`);
      for (const { key, label } of wrong) console.log(`  ${label}: 期待「${want[key]}」 結果「${got[key]}」`);
    } catch (error) {
      failed += FIELDS.length;
      console.log(`${file}: 失敗 ${(error as Error).message}`);
    }
  }),
);
process.exitCode = failed ? 1 : 0;
