import { NextResponse } from "next/server";
import { searchPlacesWithFallback } from "@/lib/maps/map.service";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ error: "q required" }, { status: 400 });
  }

  const latParam = Number(searchParams.get("lat"));
  const lngParam = Number(searchParams.get("lng"));
  const near =
    Number.isFinite(latParam) && Number.isFinite(lngParam)
      ? { lat: latParam, lng: lngParam }
      : undefined;

  const places = await searchPlacesWithFallback(q, near);
  return NextResponse.json({ places });
}
