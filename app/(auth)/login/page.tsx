"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import {
  AuthShell,
  GoogleButton,
  OrDivider,
  PasswordField,
  authInputClass,
  authLabelClass,
  authSubmitClass,
} from "@/components/AuthShell";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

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
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (oauthError) setError(oauthError.message);
  }

  return (
    <AuthShell
      title="Welcome"
      accent="back"
      subtitle="Sign in to access your QR passes and hosted events."
      footer={
        <>
          New to Spotpass?{" "}
          <Link href="/register" className="font-bold text-[#0FA958]">
            Create Account
          </Link>
        </>
      }
    >
      <GoogleButton onClick={signInWithGoogle} />
      <OrDivider />

      <form onSubmit={signIn} className="space-y-5">
        <div>
          <label htmlFor="email" className={`${authLabelClass} mb-2 block`}>
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ada.okafor@spotpass.ng"
            className={authInputClass}
          />
        </div>

        <PasswordField
          id="password"
          value={password}
          onChange={setPassword}
          placeholder="Enter your password"
          autoComplete="current-password"
          labelAside={
            <button type="button" className="text-[11px] font-bold text-[#0FA958]">
              Forgot password?
            </button>
          }
        />

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className={authSubmitClass}>
          {loading ? "Signing in..." : "Sign In"}
          {!loading && <ArrowRight size={17} />}
        </button>
      </form>
    </AuthShell>
  );
}
