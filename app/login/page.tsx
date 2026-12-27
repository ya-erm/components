"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Fingerprint } from "lucide-react";
import { getProviders, signIn } from "next-auth/react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/states";

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pocketId, setPocketId] = useState(false);

  useEffect(() => {
    let active = true;
    const failed = new URLSearchParams(location.search).has("error");
    const silent = document.cookie.split("; ").includes("pocket-silent=1");
    document.cookie = "pocket-silent=; Path=/; Max-Age=0";
    if (failed && !silent) setError("Не удалось войти. Попробуйте ещё раз или войдите по паролю.");
    void getProviders().then((providers) => {
      if (!active || !providers?.["pocket-id"]) return;
      setPocketId(true);
      if (failed || silent || document.cookie.split("; ").includes("pocket-signed-out=1")) return;
      document.cookie = "pocket-silent=1; Path=/; Max-Age=120; SameSite=Lax";
      void signIn("pocket-id", { redirectTo: "/components" }, { prompt: "none" });
    });
    return () => { active = false; };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signIn("credentials", {
      login,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Неверный логин или пароль");
      return;
    }
    router.push("/components");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-8">
      <h1 className="mb-5 text-2xl font-bold">Вход</h1>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Логин" htmlFor="login">
          <Input
            id="login"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            required
          />
        </Field>
        <Field label="Пароль" htmlFor="password">
          <div className="relative">
            <Input
              id="password"
              type={passwordVisible ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="pr-12"
              required
            />
            <button
              type="button"
              aria-label={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
              aria-controls="password"
              onClick={() => setPasswordVisible((visible) => !visible)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-[var(--color-muted)] transition hover:text-[var(--color-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="size-5"
              >
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {passwordVisible ? <path d="m3 3 18 18" /> : null}
              </svg>
            </button>
          </div>
        </Field>

        {error ? <p className="text-sm text-red-400">{error}</p> : null}

        <Button type="submit" disabled={loading}>
          {loading ? <Spinner /> : "Войти"}
        </Button>
      </form>

      {pocketId && (
        <Button
          type="button"
          variant="secondary"
          className="mt-3 w-full"
          disabled={loading}
          onClick={() => {
            document.cookie = "pocket-signed-out=; Path=/; Max-Age=0";
            document.cookie = "pocket-silent=; Path=/; Max-Age=0";
            void signIn("pocket-id", { redirectTo: "/components" });
          }}
        >
          <Fingerprint aria-hidden="true" className="size-[18px] shrink-0" />
          Войти через id.ya-erm.ru
        </Button>
      )}

      <p className="mt-6 text-center text-sm text-[var(--color-muted)]">
        Нет аккаунта?{" "}
        <Link href="/register" className="text-[var(--color-accent)] hover:underline">
          Зарегистрироваться
        </Link>
      </p>
    </main>
  );
}
