import { NextResponse } from "next/server";
import axios from "axios";
import { searchGeoapifyPlaces } from "@/lib/geoapify";
import { getAuthenticatedSupabaseUser } from "@/lib/server/supabase-auth";

export async function GET(request: Request) {
  let isSignedIn: boolean;
  try {
    isSignedIn = Boolean(await getAuthenticatedSupabaseUser());
  } catch (error) {
    console.error("Place search authentication check failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Could not verify your sign-in. Please try again." },
      { status: 503 },
    );
  }

  if (!isSignedIn) {
    return NextResponse.json({ error: "Sign in to search for event locations." }, { status: 401 });
  }

  const query = new URL(request.url).searchParams.get("q")?.trim() || "";
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json(
      { error: "Enter a location between 2 and 120 characters." },
      { status: 400 },
    );
  }

  try {
    const places = await searchGeoapifyPlaces(query);
    return NextResponse.json({ places });
  } catch (error) {
    console.error("Place search failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
      status: axios.isAxiosError(error) ? error.response?.status : undefined,
      code: axios.isAxiosError(error) ? error.code : undefined,
    });
    const configurationError =
      error instanceof Error &&
      (error.message.includes("GEOAPIFY_API_KEY") || error.message.includes("GEOAPIFY_BOUNDS"));
    const message = configurationError
      ? "Location search is not configured correctly."
      : "Location search is temporarily unavailable.";
    const status = configurationError ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
