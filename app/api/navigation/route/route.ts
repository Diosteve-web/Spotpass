import { NextResponse } from "next/server";
import { getRouteWithFallback } from "@/lib/maps/map.service";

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
