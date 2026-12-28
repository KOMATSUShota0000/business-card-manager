import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { AppError } from "./errors";
import { SESSION_SECONDS, userFromToken, type User } from "./users";

const COOKIE = "session";

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value;
}

export async function setSessionCookie(token: string | null) {
  (await cookies()).set(COOKIE, token ?? "", {
    httpOnly: true, // ブラウザーのJavaScriptから読めないようにする
    sameSite: "lax",
    path: "/",
    maxAge: token ? SESSION_SECONDS : 0,
  });
}

export async function currentUser(): Promise<User | null> {
  return userFromToken(getDb(), await sessionToken());
}

export async function requirePageUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/login");
}

export async function requireApiUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new AppError(401, "ログインの有効期限が切れました。もう一度ログインしてください");
  return user;
}
