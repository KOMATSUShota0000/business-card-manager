import type { DatabaseSync } from "node:sqlite";
import { AppError } from "./errors";
import { requireAdmin, type User } from "./users";

export const GRANT_KINDS = ["company", "department", "person"] as const;
export type GrantKind = (typeof GRANT_KINDS)[number];
export type Grant = { id: number; user_id: number; kind: GrantKind; label: string };
export type GrantTarget = { kind: GrantKind; id: number; label: string };

/** 許可対象の候補。同名の部署・人物を見分けられるよう、企業名などを必ず添える。 */
export function listTargets(db: DatabaseSync, actor: User): GrantTarget[] {
  requireAdmin(actor);
  const rows = db
    .prepare(
      `SELECT 'company' AS kind, id, name AS label FROM companies
       UNION ALL
       SELECT 'department', d.id, co.name || ' / ' || d.name
         FROM departments d JOIN companies co ON co.id = d.company_id
       UNION ALL
       SELECT 'person', c.person_id,
         c.name || '(' || COALESCE(NULLIF(c.company, ''), '会社名なし')
           || CASE c.department WHEN '' THEN '' ELSE ' / ' || c.department END
           || CASE c.email WHEN '' THEN '・名刺No.' || c.id ELSE '・' || c.email END || ')'
         FROM cards c WHERE c.id IN (SELECT MAX(id) FROM cards GROUP BY person_id)
       ORDER BY label`,
    )
    .all() as GrantTarget[];
  // node:sqlite の行はプロトタイプを持たず、クライアント部品に渡せないため写し直す
  return rows.map((row) => ({ ...row }));
}

export function listGrants(db: DatabaseSync, actor: User): Grant[] {
  const labels = new Map(listTargets(db, actor).map((t) => [`${t.kind}:${t.id}`, t.label]));
  const rows = db
    .prepare("SELECT id, user_id, company_id, department_id, person_id FROM grants ORDER BY id")
    .all() as Record<string, number | null>[];
  return rows.map((r) => {
    const kind = GRANT_KINDS.find((k) => r[`${k}_id`] !== null)!;
    return { id: r.id!, user_id: r.user_id!, kind, label: labels.get(`${kind}:${r[`${kind}_id`]}`) ?? "(不明)" };
  });
}

export function addGrant(db: DatabaseSync, actor: User, userId: number, kind: GrantKind, targetId: number) {
  requireAdmin(actor);
  if (!GRANT_KINDS.includes(kind)) throw new AppError(400, "許可の種類が正しくありません");
  const user = db.prepare("SELECT role FROM users WHERE id = ?").get(userId);
  if (user?.role !== "user") throw new AppError(400, "許可を付けられるのは一般利用者だけです");
  if (!listTargets(db, actor).some((t) => t.kind === kind && t.id === targetId)) {
    throw new AppError(400, "許可の対象が見つかりません");
  }
  // kind は上で固定の3種類に限定済み
  db.prepare(`INSERT INTO grants (user_id, ${kind}_id) VALUES (?, ?) ON CONFLICT DO NOTHING`).run(userId, targetId);
}

export function removeGrant(db: DatabaseSync, actor: User, grantId: number) {
  requireAdmin(actor);
  db.prepare("DELETE FROM grants WHERE id = ?").run(grantId);
}
