"use client";

import { signOut } from "next-auth/react";

export function SignOutButton() {
  return (
    <button
      onClick={() => {
        document.cookie = "pocket-signed-out=1; Path=/; Max-Age=31536000; SameSite=Lax";
        void signOut({ callbackUrl: "/login" });
      }}
      className="rounded-lg px-2.5 py-1.5 text-sm text-[var(--color-muted)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-fg)]"
    >
      Выйти
    </button>
  );
}
