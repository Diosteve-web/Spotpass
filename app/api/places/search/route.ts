import { NextResponse } from "next/server";
import { searchPlacesWithFallback } from "@/lib/maps/map.service";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedSupabaseUser } from "@/lib/server/supabase-auth";

export async function GET(req: Request) {
  const user = await getAuthenticatedSupabaseUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to search for directions." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`places-search:${user.id}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many place searches. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  if (!q || q.length > 120) {
    return NextResponse.json(
      { error: "Enter a place search between 1 and 120 characters." },
      { status: 400 },
    );
  }

  const latText = searchParams.get("lat");
  const lngText = searchParams.get("lng");
  let near: { lat: number; lng: number } | undefined;
  if (latText !== null || lngText !== null) {
    const latParam = Number(latText);
    const lngParam = Number(lngText);
    if (
      !Number.isFinite(latParam) ||
      !Number.isFinite(lngParam) ||
      latParam < -90 || latParam > 90 ||
      lngParam < -180 || lngParam > 180
    ) {
      return NextResponse.json({ error: "Invalid search coordinates." }, { status: 400 });
    }
    near = { lat: latParam, lng: lngParam };
  }

  const places = await searchPlacesWithFallback(q, near);
  return NextResponse.json({ places });
}
