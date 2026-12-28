import type { DatabaseSync } from "node:sqlite";
import { AppError } from "./errors";
import { FIELDS, type CardFields, type ImageType } from "./fields";
import { toKey, toSearchTerms } from "./normalize";
import type { User } from "./users";

export type Card = CardFields & { id: number; created_at: string; created_by: number; created_by_email: string };

/**
 * 閲覧権限の唯一の判定。名刺を読むSQLは必ずこの条件を通す。
 * 企業・部署が空の名刺はIDがNULLで、NULLとの比較は真にならないため許可は広がらない。
 */
function visibleTo(user: User): { sql: string; params: number[] } {
  if (user.role === "admin") return { sql: "1 = 1", params: [] };
  return {
    sql: `(c.created_by = ? OR EXISTS (
      SELECT 1 FROM grants g WHERE g.user_id = ? AND (
        g.company_id = c.company_id OR g.department_id = c.department_id OR g.person_id = c.person_id)))`,
    params: [user.id, user.id],
  };
}

const SELECT_CARD = `SELECT c.id, ${FIELDS.map((f) => `c.${f.key}`).join(", ")}, c.created_at, c.created_by,
  u.email AS created_by_email FROM cards c JOIN users u ON u.id = c.created_by`;

export function listCards(db: DatabaseSync, user: User, query = ""): Card[] {
  const visible = visibleTo(user);
  const terms = toSearchTerms(query);
  const where = [visible.sql, ...terms.map(() => "(instr(c.name_key, ?) > 0 OR instr(c.company_key, ?) > 0)")];
  return db
    .prepare(`${SELECT_CARD} WHERE ${where.join(" AND ")} ORDER BY c.id DESC`)
    .all(...visible.params, ...terms.flatMap((t) => [t, t])) as Card[];
}

export function getCard(db: DatabaseSync, user: User, id: number): Card | null {
  const visible = visibleTo(user);
  const row = db.prepare(`${SELECT_CARD} WHERE c.id = ? AND ${visible.sql}`).get(id, ...visible.params);
  return (row as Card | undefined) ?? null;
}

export function getCardImage(db: DatabaseSync, user: User, id: number) {
  const visible = visibleTo(user);
  const row = db
    .prepare(`SELECT c.image AS data, c.image_type AS type FROM cards c WHERE c.id = ? AND ${visible.sql}`)
    .get(id, ...visible.params);
  return (row as { data: Uint8Array<ArrayBuffer>; type: ImageType } | undefined) ?? null;
}

function upsertCompany(db: DatabaseSync, name: string): number | null {
  if (!name) return null;
  const key = toKey(name);
  db.prepare("INSERT INTO companies (name, key) VALUES (?, ?) ON CONFLICT DO NOTHING").run(name, key);
  return (db.prepare("SELECT id FROM companies WHERE key = ?").get(key) as { id: number }).id;
}

function upsertDepartment(db: DatabaseSync, companyId: number | null, name: string): number | null {
  if (!companyId || !name) return null;
  const key = toKey(name);
  db.prepare("INSERT INTO departments (company_id, name, key) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(
    companyId,
    name,
    key,
  );
  return (
    db.prepare("SELECT id FROM departments WHERE company_id = ? AND key = ?").get(companyId, key) as { id: number }
  ).id;
}

/** 企業かメールが空なら同一人物と断定できないので、常に別人として登録する。 */
function resolvePerson(db: DatabaseSync, companyId: number | null, name: string, email: string): number {
  const nameKey = toKey(name);
  const emailKey = toKey(email);
  if (companyId && emailKey) {
    const found = db
      .prepare("SELECT id FROM persons WHERE company_id = ? AND name_key = ? AND email_key = ?")
      .get(companyId, nameKey, emailKey) as { id: number } | undefined;
    if (found) return found.id;
  }
  return Number(
    db
      .prepare("INSERT INTO persons (company_id, name_key, email_key) VALUES (?, ?, ?)")
      .run(companyId, nameKey, emailKey).lastInsertRowid,
  );
}

function cleanFields(input: CardFields): CardFields {
  const f = Object.fromEntries(FIELDS.map(({ key }) => [key, input[key].trim()])) as CardFields;
  if (!f.name) throw new AppError(400, "氏名を入力してください");
  if (FIELDS.some(({ key }) => f[key].length > 500)) throw new AppError(400, "各項目は500文字以内で入力してください");
  return f;
}

function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function createCard(
  db: DatabaseSync,
  user: User,
  input: CardFields,
  image: { data: Uint8Array; type: ImageType },
): number {
  const f = cleanFields(input);
  return transaction(db, () => {
    const companyId = upsertCompany(db, f.company);
    const departmentId = upsertDepartment(db, companyId, f.department);
    const personId = resolvePerson(db, companyId, f.name, f.email);
    const result = db
      .prepare(
        `INSERT INTO cards (name, company, department, title, email, phone, address, website,
          name_key, company_key, company_id, department_id, person_id, image, image_type, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        ...FIELDS.map(({ key }) => f[key]),
        toKey(f.name), toKey(f.company), companyId, departmentId, personId,
        image.data, image.type, user.id,
      );
    return Number(result.lastInsertRowid);
  });
}

/** 編集・削除できるのは登録者本人とadminだけ。閲覧許可では編集できない。 */
export function canEdit(user: User, card: Card): boolean {
  return user.role === "admin" || card.created_by === user.id;
}

function requireEditable(db: DatabaseSync, user: User, id: number): Card {
  const card = getCard(db, user, id);
  if (!card) throw new AppError(404, "名刺が見つかりません");
  if (!canEdit(user, card)) throw new AppError(403, "編集・削除できるのは、登録した本人と管理者だけです");
  return card;
}

/** 名刺が1枚もなくなった企業・部署・人物を、付いていた許可ごと消す。 */
function removeUnused(db: DatabaseSync) {
  for (const kind of ["person", "department", "company"]) {
    const table = { person: "persons", department: "departments", company: "companies" }[kind];
    const unused = `SELECT t.id FROM ${table} t WHERE NOT EXISTS (SELECT 1 FROM cards c WHERE c.${kind}_id = t.id)`;
    db.exec(`DELETE FROM grants WHERE ${kind}_id IN (${unused}); DELETE FROM ${table} WHERE id IN (${unused});`);
  }
}

/** 会社・部署・人物のIDも付け直し、閲覧許可が編集後の内容に従うようにする。 */
export function updateCard(db: DatabaseSync, user: User, id: number, input: CardFields) {
  const f = cleanFields(input);
  transaction(db, () => {
    const old = requireEditable(db, user, id);
    const companyId = upsertCompany(db, f.company);
    const departmentId = upsertDepartment(db, companyId, f.department);
    // 人物を決める3項目が同じなら、同じ人物のまま(メールが空の名刺でも許可を保つ)
    const samePerson = (["company", "name", "email"] as const).every((k) => toKey(old[k]) === toKey(f[k]));
    const personId = samePerson
      ? (db.prepare("SELECT person_id FROM cards WHERE id = ?").get(id) as { person_id: number }).person_id
      : resolvePerson(db, companyId, f.name, f.email);
    db.prepare(
      `UPDATE cards SET ${FIELDS.map(({ key }) => `${key} = ?`).join(", ")},
         name_key = ?, company_key = ?, company_id = ?, department_id = ?, person_id = ? WHERE id = ?`,
    ).run(...FIELDS.map(({ key }) => f[key]), toKey(f.name), toKey(f.company), companyId, departmentId, personId, id);
    removeUnused(db);
  });
}

export function deleteCard(db: DatabaseSync, user: User, id: number) {
  transaction(db, () => {
    requireEditable(db, user, id);
    db.prepare("DELETE FROM cards WHERE id = ?").run(id);
    removeUnused(db);
  });
}
