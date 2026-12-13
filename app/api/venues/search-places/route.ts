import { NextResponse } from "next/server";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";
import { searchGeoapifyPlaces } from "@/lib/geoapify";

export async function GET(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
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
    console.error("Place search failed.", error);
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
