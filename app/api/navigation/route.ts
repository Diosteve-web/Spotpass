import axios from "axios";
import { NextResponse } from "next/server";
import {
  getGeoapifyApiKey,
  isGeoapifyCoordinateWithinBounds,
} from "@/lib/geoapify";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";
import { consumeRateLimit } from "@/lib/rate-limit";

type GeoapifyRouteFeature = {
  geometry?: { coordinates?: unknown };
  properties?: { distance?: unknown; time?: unknown };
};

export async function GET(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to request walking directions." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`walking-route:${user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many route requests. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const params = new URL(request.url).searchParams;
  const originLatitude = Number(params.get("originLatitude"));
  const originLongitude = Number(params.get("originLongitude"));
  const destinationLatitude = Number(params.get("destinationLatitude"));
  const destinationLongitude = Number(params.get("destinationLongitude"));

  if (
    !isGeoapifyCoordinateWithinBounds(originLongitude, originLatitude) ||
    !isGeoapifyCoordinateWithinBounds(destinationLongitude, destinationLatitude)
  ) {
    return NextResponse.json(
      { error: "Both walking directions points must be within the configured area." },
      { status: 400 },
    );
  }

  try {
    const response = await axios.get<{ features?: GeoapifyRouteFeature[] }>(
      "https://api.geoapify.com/v1/routing",
      {
        params: {
          waypoints: `${originLatitude},${originLongitude}|${destinationLatitude},${destinationLongitude}`,
          mode: "walk",
          format: "geojson",
          apiKey: getGeoapifyApiKey(),
        },
        timeout: 10000,
      },
    );

    const feature = response.data.features?.[0];
    const coordinates = feature?.geometry?.coordinates;
    const distanceMeters = Number(feature?.properties?.distance);
    const durationSeconds = Number(feature?.properties?.time);
    if (
      !Array.isArray(coordinates) ||
      coordinates.length < 2 ||
      !coordinates.every(
        (coordinate) =>
          Array.isArray(coordinate) &&
          coordinate.length >= 2 &&
          Number.isFinite(coordinate[0]) &&
          Number.isFinite(coordinate[1]),
      ) ||
      !Number.isFinite(distanceMeters) ||
      distanceMeters < 0 ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds < 0
    ) {
      return NextResponse.json(
        { error: "Geoapify did not return a usable walking route." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      route: { coordinates, distanceMeters, durationSeconds },
    });
  } catch (error) {
    console.error("Walking route request failed.", error);
    return NextResponse.json(
      { error: "Walking directions are temporarily unavailable." },
      { status: 502 },
    );
  }
}
