import Link from "next/link";
import { Shell } from "@/components/shell";
import { requirePageUser } from "@/lib/auth";
import { listCards } from "@/lib/cards";
import { getDb } from "@/lib/db";

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const user = await requirePageUser();
  const q = [(await searchParams).q ?? ""].flat().join(" ");
  const cards = listCards(getDb(), user, q);
  return (
    <Shell user={user}>
      <div className="row between">
        <h1>名刺一覧</h1>
        <Link className="button" href="/cards/new">+ 名刺を登録</Link>
      </div>
      <form className="row" role="search">
        <input key={q} name="q" defaultValue={q} placeholder="氏名・会社名で検索" aria-label="氏名・会社名で検索" />
        <button>検索</button>
        {q && <Link href="/">条件をクリア</Link>}
      </form>
      <p className="muted">{q ? `「${q}」の検索結果 ` : ""}{cards.length}件</p>
      {cards.length === 0 ? (
        <div className="panel empty">
          {q ? "一致する名刺がありません。別の言葉で検索してください。" : "閲覧できる名刺がまだありません。「名刺を登録」から画像を取り込んでください。"}
        </div>
      ) : (
        <table className="panel">
          <thead><tr><th>氏名</th><th>会社名</th><th>部署・役職</th><th>電話番号</th><th>メールアドレス</th><th>登録者</th></tr></thead>
          <tbody>
            {cards.map((c) => (
              <tr key={c.id}>
                <td><Link className="cover" href={`/cards/${c.id}`}>{c.name}</Link></td>
                <td>{c.company}</td>
                <td>{[c.department, c.title].filter(Boolean).join(" / ")}</td>
                <td>{c.phone}</td>
                <td>{c.email}</td>
                <td className="muted">{c.created_by_email}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Shell>
  );
}
