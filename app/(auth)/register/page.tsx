"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, Moon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createClient();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <main className="min-h-screen flex bg-[#F7FAF8]">
      <section className="relative hidden lg:flex lg:w-1/2 overflow-hidden bg-[#06301C]">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-40 mix-blend-overlay"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1400&q=85')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06301C]/20 via-transparent to-[#06301C]/70" />
        <div className="relative z-10 flex w-full flex-col justify-between p-10 xl:p-14">
          <Link href="/" className="flex items-center gap-2 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xl font-black text-black">
              S
            </span>
            <span className="text-lg font-bold">Spotpass</span>
          </Link>
          <div className="mb-10">
            <p className="mb-3 text-xs font-bold tracking-[0.16em] text-[#3B9D68]">
              SPOTPASS
            </p>
            <h1 className="text-4xl font-black leading-tight text-white xl:text-5xl">
              Your spot. Your pass.
            </h1>
            <p className="mt-4 text-[10px] font-bold tracking-[0.12em] text-white/55">
              LIVE EVENTS ACROSS LAGOS, IFE, ABUJA &amp; OSOGBO
            </p>
          </div>
        </div>
      </section>

      <section className="relative flex w-full items-center justify-center px-6 py-12 lg:w-1/2">
        <button
          type="button"
          aria-label="Toggle dark mode"
          className="absolute right-8 top-8 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/80 text-[#06301C] shadow-sm"
        >
          <Moon size={17} />
        </button>

        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-4xl font-black tracking-tight text-[#06301C]">
              Create{" "}
              <span className="font-serif italic text-[#0FA958]">account</span>
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Join SpotPass and start finding your next event.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="fullName" className="mb-2 block text-xs font-bold text-slate-700">
                Full Name
              </label>
              <input
                id="fullName"
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Ada Okafor"
                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none focus:border-[#0FA958]"
              />
            </div>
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
                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none focus:border-[#0FA958]"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-2 block text-xs font-bold text-slate-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Create a password"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 pr-12 text-sm outline-none focus:border-[#0FA958]"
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
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-sm font-bold text-white disabled:opacity-70"
            >
              {loading ? "Creating account..." : "Create Account"}
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="mt-10 text-center text-xs text-slate-500">
            Already have an account?{" "}
            <Link href="/login" className="font-bold text-[#0FA958]">
              Sign In
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
