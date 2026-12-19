import { NextResponse } from "next/server";
import { AiUnavailableError } from "@/lib/aiRouter";
import {
  chooseBestGeoapifyPlace,
  searchGeoapifyPlaces,
} from "@/lib/geoapify";
import { getAuthenticatedSupabaseUser } from "@/lib/server/supabase-auth";

export async function POST(request: Request) {
  let isSignedIn: boolean;
  try {
    isSignedIn = Boolean(await getAuthenticatedSupabaseUser());
  } catch (error) {
    console.error("Place matching authentication check failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Could not verify your sign-in. Please try again." },
      { status: 503 },
    );
  }

  if (!isSignedIn) {
    return NextResponse.json({ error: "Sign in to match an event location." }, { status: 401 });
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
    const configurationError =
      error instanceof Error &&
      (error.message.includes("GEOAPIFY_API_KEY") || error.message.includes("GEOAPIFY_BOUNDS"));
    return NextResponse.json(
      {
        error: configurationError
          ? "Location search is not configured correctly."
          : "Location search is temporarily unavailable.",
      },
      { status: configurationError ? 503 : 502 },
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
