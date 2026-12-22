import { connection, NextResponse } from "next/server";
import axios from "axios";
import {
  getGeoapifyConfigurationMessage,
  getGeoapifyRequestErrorMessage,
  searchGeoapifyPlaces,
} from "@/lib/geoapify";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedSupabaseUser } from "@/lib/server/supabase-auth";

export async function GET(request: Request) {
  await connection();
  let user: Awaited<ReturnType<typeof getAuthenticatedSupabaseUser>>;
  try {
    user = await getAuthenticatedSupabaseUser();
  } catch (error) {
    console.error("Place search authentication check failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Could not verify your sign-in. Please try again." },
      { status: 503 },
    );
  }

  if (!user) {
    return NextResponse.json({ error: "Sign in to search for event locations." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`venue-search:${user.id}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many location searches. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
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
    const configurationMessage = getGeoapifyConfigurationMessage(error);
    const message =
      configurationMessage ?? getGeoapifyRequestErrorMessage(error);
    const status = configurationMessage ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
