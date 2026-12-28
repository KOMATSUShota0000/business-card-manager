import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <h1>見つかりません</h1>
      <p>ページが存在しないか、閲覧権限がありません。</p>
      <Link href="/">名刺一覧へ</Link>
    </main>
  );
}
