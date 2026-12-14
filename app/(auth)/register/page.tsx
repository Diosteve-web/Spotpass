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

export default function RegisterPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const authError = useSyncExternalStore(
    subscribeToLocation,
    getLocationError,
    () => "",
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    const { data, error: signUpError } = await supabase.auth.signUp({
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

    if (data.session) {
      router.push("/explore");
      router.refresh();
      return;
    }

    setNotice("Check your email to confirm your account, then sign in.");
    setLoading(false);
  }

  async function signUpWithGoogle() {
    setLoading(true);
    setError("");
    setNotice("");
    const redirectUrl = new URL("/auth/callback", window.location.origin);
    redirectUrl.searchParams.set("next", "/explore");
    redirectUrl.searchParams.set("error_return_to", "/register");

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
      title="Create"
      accent="account"
      subtitle="Join Spotpass and start finding your next event."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-[#0FA958]">
            Sign In
          </Link>
        </>
      }
    >
      <GoogleButton
        onClick={signUpWithGoogle}
        disabled={loading}
        label={loading ? "Connecting to Google..." : "Continue with Google"}
      />
      <OrDivider text="or sign up with your email" />

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="fullName" className={`${authLabelClass} mb-2 block`}>
            Full Name
          </label>
          <input
            id="fullName"
            required
            autoComplete="name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Ada Okafor"
            className={authInputClass}
          />
        </div>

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
          placeholder="Create a password"
          autoComplete="new-password"
          minLength={6}
        />

        {(error || authError) && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-300"
          >
            {error || authError}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-xl bg-[#E3F3E9] px-3 py-2 text-sm text-[#06301C] dark:bg-[#0FA958]/15 dark:text-[#9BE0B4]"
          >
            {notice}
          </p>
        )}

        <button type="submit" disabled={loading} className={authSubmitClass}>
          {loading ? "Creating account..." : "Create Account"}
          {!loading && <ArrowRight size={17} />}
        </button>
      </form>
    </AuthShell>
  );
}
