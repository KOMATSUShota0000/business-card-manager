import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ensureInitialAdmin } from "./users";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  key TEXT NOT NULL UNIQUE
);
-- 部署は必ず企業に属する。同名部署でも企業が違えば別の行になる。
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  name TEXT NOT NULL,
  key TEXT NOT NULL,
  UNIQUE (company_id, key)
);
-- 同一人物とみなすのは 企業・氏名・メールがすべて一致したときだけ。
CREATE TABLE IF NOT EXISTS persons (
  id INTEGER PRIMARY KEY,
  company_id INTEGER REFERENCES companies(id),
  name_key TEXT NOT NULL,
  email_key TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL, company TEXT NOT NULL, department TEXT NOT NULL, title TEXT NOT NULL,
  email TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, website TEXT NOT NULL,
  name_key TEXT NOT NULL, company_key TEXT NOT NULL,
  company_id INTEGER REFERENCES companies(id),
  department_id INTEGER REFERENCES departments(id),
  person_id INTEGER NOT NULL REFERENCES persons(id),
  image BLOB NOT NULL, image_type TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS grants (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER REFERENCES companies(id),
  department_id INTEGER REFERENCES departments(id),
  person_id INTEGER REFERENCES persons(id),
  CHECK ((company_id IS NOT NULL) + (department_id IS NOT NULL) + (person_id IS NOT NULL) = 1),
  UNIQUE (user_id, company_id),
  UNIQUE (user_id, department_id),
  UNIQUE (user_id, person_id)
);
`;

export function openDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

// 開発時のホットリロードで接続が増えないよう globalThis に保持する
const store = globalThis as unknown as { cardDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (!store.cardDb) {
    const dir = path.resolve(process.env.DATA_DIR || "data");
    mkdirSync(dir, { recursive: true });
    const db = openDb(path.join(dir, "app.db"));
    ensureInitialAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    store.cardDb = db;
  }
  return store.cardDb;
}
