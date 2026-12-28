import Link from "next/link";
import type { ReactNode } from "react";
import type { User } from "@/lib/users";
import { LogoutButton } from "./logout-button";

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">名刺管理</Link>
        <nav>
          <Link href="/">名刺一覧</Link>
          <Link href="/cards/new">名刺を登録</Link>
          {user.role === "admin" && <Link href="/admin">利用者・閲覧許可</Link>}
        </nav>
        <span className="muted">{user.email}({user.role === "admin" ? "管理者" : "一般"})</span>
        <LogoutButton />
      </header>
      <main>{children}</main>
    </>
  );
}
