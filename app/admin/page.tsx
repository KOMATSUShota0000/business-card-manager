import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { requirePageUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listGrants, listTargets } from "@/lib/grants";
import { listUsers } from "@/lib/users";
import { AddUser, ResetPassword, UserGrants } from "./forms";

export default async function AdminPage() {
  const user = await requirePageUser();
  if (user.role !== "admin") notFound();
  const db = getDb();
  const users = listUsers(db, user);
  const grants = listGrants(db, user);
  const targets = listTargets(db, user);
  return (
    <Shell user={user}>
      <h1>利用者・閲覧許可</h1>
      <AddUser />
      <h2>利用者({users.length}人)</h2>
      {users.map((u) => (
        <section className="panel stack" key={u.id}>
          <h3>{u.email} <span className="badge">{u.role === "admin" ? "管理者" : "一般"}</span></h3>
          {u.role === "admin" ? (
            <p className="muted">すべての名刺を閲覧できます。</p>
          ) : (
            <>
              <UserGrants userId={u.id} email={u.email} grants={grants.filter((g) => g.user_id === u.id)} targets={targets} />
              <ResetPassword userId={u.id} email={u.email} />
            </>
          )}
        </section>
      ))}
    </Shell>
  );
}
