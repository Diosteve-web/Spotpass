"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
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

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function getLocationError() {
  return new URLSearchParams(window.location.search).get("error") ?? "";
}

function getNextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/explore";
}

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const authError = useSyncExternalStore(
    subscribeToLocation,
    getLocationError,
    () => "",
  );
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

    router.push(getNextPath());
    router.refresh();
  }

  async function signInWithGoogle() {
    setLoading(true);
    setError("");
    const redirectUrl = new URL("/auth/callback", window.location.origin);
    redirectUrl.searchParams.set("next", "/explore");
    redirectUrl.searchParams.set("error_return_to", "/login");

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectUrl.toString(),
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setLoading(false);
      }
    } catch (oauthError) {
      setError(
        oauthError instanceof Error
          ? oauthError.message
          : "Could not start Google sign-in. Please try again.",
      );
      setLoading(false);
    }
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
      <GoogleButton
        onClick={signInWithGoogle}
        disabled={loading}
        label={loading ? "Connecting to Google..." : "Continue with Google"}
      />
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

        {(error || authError) && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-300"
          >
            {error || authError}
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
