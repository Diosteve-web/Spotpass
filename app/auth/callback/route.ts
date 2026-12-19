import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

function getSafeNextPath(next: string | null, origin: string) {
  if (!next?.startsWith("/") || next.startsWith("//")) return "/";

  const destination = new URL(next, origin);
  if (destination.origin !== origin) return "/";

  return `${destination.pathname}${destination.search}${destination.hash}`;
}

function getErrorRedirect(origin: string, path: string, message: string) {
  const redirectUrl = new URL(path, origin);
  redirectUrl.searchParams.set("error", message);
  return NextResponse.redirect(redirectUrl);
}

export async function GET(request: Request) {
  const callbackUrl = new URL(request.url);
  const { searchParams, origin } = callbackUrl;
  const code = searchParams.get("code");
  const next = getSafeNextPath(searchParams.get("next"), origin);
  const errorReturnTo =
    searchParams.get("error_return_to") === "/register" ? "/register" : "/login";

  if (searchParams.has("error")) {
    const message =
      searchParams.get("error") === "access_denied"
        ? "Google sign-in was cancelled."
        : "Google sign-in could not be completed. Please try again.";
    return getErrorRedirect(origin, errorReturnTo, message);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const name =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          "Student";

        try {
          if (!user.email) {
            throw new Error("Supabase returned a user without an email address.");
          }

          await prisma.user.upsert({
            where: { supabaseId: user.id },
            update: {
              email: user.email,
              name,
            },
            create: {
              supabaseId: user.id,
              email: user.email,
              name,
              role: "STUDENT",
            },
          });
        } catch (profileError) {
          // Supabase owns the auth session. A temporary app-database failure
          // should not discard a successful login or prevent its redirect.
          console.error("User signed in, but app profile sync failed.", profileError);
        }
      }

      return NextResponse.redirect(new URL(next, origin));
    }
  }

  return getErrorRedirect(
    origin,
    errorReturnTo,
    "Sign-in could not be completed. Please try again.",
  );
}
