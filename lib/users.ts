import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { AppError } from "./errors";
import { hashPassword, verifyPassword } from "./password";

export type User = { id: number; email: string; role: "admin" | "user" };

export const SESSION_SECONDS = 60 * 60 * 24 * 7;
const USER_COLUMNS = "u.id, u.email, u.role";
const DUMMY_HASH = hashPassword(randomBytes(16).toString("hex"));

const normalizeEmail = (email: string) => email.normalize("NFKC").trim().toLowerCase();
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function checkPassword(password: string) {
  if (password.length < 8) throw new AppError(400, "パスワードは8文字以上にしてください");
}

function insertUser(db: DatabaseSync, email: string, password: string, role: User["role"]) {
  const address = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+$/.test(address)) throw new AppError(400, "メールアドレスの形式が正しくありません");
  checkPassword(password);
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(address)) {
    throw new AppError(409, "このメールアドレスは登録済みです");
  }
  db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)").run(
    address,
    hashPassword(password),
    role,
  );
}

export function ensureInitialAdmin(db: DatabaseSync, email?: string, password?: string) {
  if (db.prepare("SELECT 1 FROM users WHERE role = 'admin'").get()) return;
  if (!email || !password) {
    throw new Error("初期adminが未設定です。.env.local に ADMIN_EMAIL と ADMIN_PASSWORD を設定してください");
  }
  insertUser(db, email, password, "admin");
}

export function requireAdmin(actor: User) {
  if (actor.role !== "admin") throw new AppError(403, "この操作は管理者だけが行えます");
}

/** 追加できるのは一般利用者だけ。roleは引数で受け取らない。 */
export function addUser(db: DatabaseSync, actor: User, email: string, password: string) {
  requireAdmin(actor);
  insertUser(db, email, password, "user");
}

/** 一般利用者のパスワードを再設定し、その利用者のログインをすべて無効にする。 */
export function resetPassword(db: DatabaseSync, actor: User, userId: number, password: string) {
  requireAdmin(actor);
  checkPassword(password);
  const passwordHash = hashPassword(password);
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ? AND role = 'user'")
      .run(passwordHash, userId);
    if (Number(result.changes) === 0) throw new AppError(404, "対象の一般利用者が見つかりません");
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function listUsers(db: DatabaseSync, actor: User): User[] {
  requireAdmin(actor);
  return db.prepare(`SELECT ${USER_COLUMNS} FROM users u ORDER BY u.id`).all() as User[];
}

export function login(db: DatabaseSync, email: string, password: string): string {
  const row = db
    .prepare("SELECT id, password_hash FROM users WHERE email = ?")
    .get(normalizeEmail(email)) as { id: number; password_hash: string } | undefined;
  // 未登録でも同じ計算をして、応答時間や文言から登録の有無を推測されにくくする
  const ok = verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) throw new AppError(401, "メールアドレスまたはパスワードが違います");
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(
    hashToken(token),
    row.id,
    Date.now() + SESSION_SECONDS * 1000,
  );
  return token;
}

export function logout(db: DatabaseSync, token: string) {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

/** roleは毎回DBから読むので、ブラウザー側から変更できない。 */
export function userFromToken(db: DatabaseSync, token: string | undefined): User | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT ${USER_COLUMNS} FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), Date.now());
  return (row as User | undefined) ?? null;
}
