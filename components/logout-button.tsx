"use client";
import { useState } from "react";
import { send } from "./send";

export function LogoutButton() {
  const [failed, setFailed] = useState(false);
  return (
    <button
      className="link"
      onClick={() => send("/api/logout", "POST").then(() => location.assign("/login"), () => setFailed(true))}
    >
      {failed ? "ログアウト失敗(再試行)" : "ログアウト"}
    </button>
  );
}
