"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import AuthVisual from "@/components/AuthVisual";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const { error: signInError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  async function signInWithGoogle() {
    setError("");
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  }

  return (
    <main className="min-h-screen flex bg-[#F7FAF8] dark:bg-[#07140d]">
      <AuthVisual />

      <section className="relative flex w-full items-center justify-center px-6 py-12 lg:w-1/2">
        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label="Toggle theme"
          className="absolute right-8 top-8 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-[#06301C] shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white"
        >
          {resolvedTheme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <div className="auth-form-enter w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-4xl font-black tracking-tight text-[#06301C]">
              Welcome{" "}
              <span className="font-serif italic text-[#0FA958]">back</span>
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Sign in to access your QR passes and hosted events.
            </p>
          </div>

          <button
            type="button"
            onClick={signInWithGoogle}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.23-.16-1.8H9v3.4h4.84a4.14 4.14 0 0 1-1.8 2.72v2.22h2.9c1.7-1.56 2.7-3.86 2.7-6.54Z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.22c-.8.54-1.83.86-3.06.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.29A9 9 0 0 0 9 18Z" />
              <path fill="#FBBC05" d="M3.95 10.75A5.4 5.4 0 0 1 3.66 9c0-.61.1-1.2.29-1.75V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.99-2.29Z" />
              <path fill="#EA4335" d="M9 3.54c1.32 0 2.5.45 3.44 1.34l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l2.99 2.29C4.66 5.12 6.65 3.54 9 3.54Z" />
            </svg>
            Continue With Google
          </button>

          <div className="my-7 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              or use your email
            </span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={signIn} className="space-y-5">
            <div>
              <label htmlFor="email" className="mb-2 block text-xs font-bold text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="ada.okafor@spotpass.ng"
                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0FA958] focus:ring-2 focus:ring-[#0FA958]/10"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="password" className="text-xs font-bold text-slate-700">
                  Password
                </label>
                <button type="button" className="text-[11px] font-bold text-[#0FA958]">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0FA958] focus:ring-2 focus:ring-[#0FA958]/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-sm font-bold text-white transition hover:bg-[#0A4429] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? "Signing in..." : "Sign In"}
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="mt-10 text-center text-xs text-slate-500">
            New to Spotpass?{" "}
            <Link href="/register" className="font-bold text-[#0FA958]">
              Create Account
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
