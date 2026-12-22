import { NextResponse } from "next/server";
import { getRouteWithFallback } from "@/lib/maps/map.service";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedSupabaseUser } from "@/lib/server/supabase-auth";

export { GET } from "@/app/api/navigation/route";

type RouteRequestBody = {
  start?: { lat?: unknown; lng?: unknown };
  end?: { lat?: unknown; lng?: unknown };
  mode?: unknown;
};

function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export async function POST(req: Request) {
  const user = await getAuthenticatedSupabaseUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to request directions." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`navigation-route:${user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many route requests. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: RouteRequestBody;
  try {
    body = (await req.json()) as RouteRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const startLat = Number(body.start?.lat);
  const startLng = Number(body.start?.lng);
  const endLat = Number(body.end?.lat);
  const endLng = Number(body.end?.lng);
  const mode = body.mode === "drive" ? "drive" : "walk";

  if (!isValidCoord(startLat, startLng) || !isValidCoord(endLat, endLng)) {
    return NextResponse.json(
      { error: "Valid start and end coordinates ({ lat, lng }) are required." },
      { status: 400 },
    );
  }

  try {
    const route = await getRouteWithFallback(
      { lat: startLat, lng: startLng },
      { lat: endLat, lng: endLng },
      mode,
    );
    return NextResponse.json({ route });
  } catch (error) {
    console.error("Navigation route failed.", error);
    return NextResponse.json(
      { error: "Could not calculate route right now." },
      { status: 502 },
    );
  }
}
