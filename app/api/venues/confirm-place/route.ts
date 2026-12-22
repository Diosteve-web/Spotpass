import { NextResponse } from "next/server";
import { AiUnavailableError } from "@/lib/aiRouter";
import {
  chooseBestGeoapifyPlace,
  getGeoapifyConfigurationMessage,
  getGeoapifyRequestErrorMessage,
  searchGeoapifyPlaces,
} from "@/lib/geoapify";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedSupabaseUser } from "@/lib/server/supabase-auth";

export async function POST(request: Request) {
  let user: Awaited<ReturnType<typeof getAuthenticatedSupabaseUser>>;
  try {
    user = await getAuthenticatedSupabaseUser();
  } catch (error) {
    console.error("Place matching authentication check failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Could not verify your sign-in. Please try again." },
      { status: 503 },
    );
  }

  if (!user) {
    return NextResponse.json({ error: "Sign in to match an event location." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`venue-confirm:${user.id}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many AI place matches. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("query" in body) ||
    typeof body.query !== "string"
  ) {
    return NextResponse.json({ error: "A place search query is required." }, { status: 400 });
  }

  const query = body.query.trim();
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json(
      { error: "Enter a location between 2 and 120 characters." },
      { status: 400 },
    );
  }

  let candidates;
  try {
    candidates = await searchGeoapifyPlaces(query);
  } catch (error) {
    console.error("Geoapify AI candidate search failed.", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    const configurationMessage = getGeoapifyConfigurationMessage(error);
    return NextResponse.json(
      {
        error:
          configurationMessage ?? getGeoapifyRequestErrorMessage(error),
      },
      { status: configurationMessage ? 503 : 502 },
    );
  }

  try {
    const place = await chooseBestGeoapifyPlace(query, candidates);
    return NextResponse.json({ place });
  } catch (error) {
    console.error("AI place matching failed.", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      {
        error:
          error instanceof AiUnavailableError
            ? error.message
            : "AI could not safely match a location. Choose a Geoapify result instead.",
      },
      { status: error instanceof AiUnavailableError ? 503 : 502 },
    );
  }
}
