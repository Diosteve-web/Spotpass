import type { MapStrategy } from "./map.strategy";
import type { LatLng, Place, RouteResult, RouteStep } from "./map.types";

type TomTomSearchResult = {
  id?: string;
  poi?: { name?: string };
  address?: { freeformAddress?: string };
  position?: { lat: number; lon: number };
  score?: number;
};

type TomTomRouteResponse = {
  routes?: Array<{
    summary?: {
      lengthInMeters?: number;
      travelTimeInSeconds?: number;
    };
    legs?: Array<{
      points?: Array<{ latitude: number; longitude: number }>;
    }>;
    guidance?: {
      instructions?: Array<{
        message?: string;
        routeOffsetInMeters?: number;
        travelTimeInSeconds?: number;
        point?: { latitude: number; longitude: number };
      }>;
    };
  }>;
};

export class TomTomStrategy implements MapStrategy {
  name = "tomtom";

  private getApiKey() {
    const key = process.env.TOMTOM_API_KEY;
    if (!key) throw new Error("TOMTOM_API_KEY is not configured.");
    return key;
  }

  async searchPlaces(query: string, near?: LatLng): Promise<Place[]> {
    const apiKey = this.getApiKey();
    const nearParams = near ? `&lat=${near.lat}&lon=${near.lng}` : "";
    const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(
      query,
    )}.json?key=${apiKey}&countrySet=NG&limit=5${nearParams}`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`TomTom search failed: ${res.status}`);

    const data = (await res.json()) as { results?: TomTomSearchResult[] };
    return (data.results ?? [])
      .filter((r) => r.position)
      .map((r) => ({
        id: r.id || `${r.position!.lat},${r.position!.lon}`,
        name: r.poi?.name || r.address?.freeformAddress || "Unknown place",
        address: r.address?.freeformAddress || "",
        lat: r.position!.lat,
        lng: r.position!.lon,
        confidence: r.score,
        provider: this.name,
      }));
  }

  async reverseGeocode(lat: number, lng: number): Promise<Place | null> {
    const apiKey = this.getApiKey();
    const url = `https://api.tomtom.com/search/2/reverseGeocode/${lat},${lng}.json?key=${apiKey}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      addresses?: Array<{
        id?: string;
        address?: { freeformAddress?: string };
      }>;
    };
    const r = data.addresses?.[0];
    if (!r) return null;

    return {
      id: r.id || `${lat},${lng}`,
      name: r.address?.freeformAddress || "Selected location",
      address: r.address?.freeformAddress || "",
      lat,
      lng,
      provider: this.name,
    };
  }

  async getRoute(
    start: LatLng,
    end: LatLng,
    mode: "walk" | "drive" = "walk",
  ): Promise<RouteResult> {
    const apiKey = this.getApiKey();
    const travelMode = mode === "walk" ? "pedestrian" : "car";
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${start.lat},${start.lng}:${end.lat},${end.lng}/json?key=${apiKey}&travelMode=${travelMode}&instructionsType=text`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`TomTom route failed: ${res.status}`);

    const data = (await res.json()) as TomTomRouteResponse;
    const route = data.routes?.[0];
    if (!route) throw new Error("TomTom returned no route.");

    const points: Array<[number, number]> = (route.legs ?? []).flatMap((leg) =>
      (leg.points ?? []).map((p): [number, number] => [p.longitude, p.latitude]),
    );

    const instructions = route.guidance?.instructions ?? [];
    const totalLength = Number(route.summary?.lengthInMeters ?? 0);

    const steps: RouteStep[] = instructions.map((inst, index) => {
      const currentOffset = Number(inst.routeOffsetInMeters ?? 0);
      const nextOffset =
        index + 1 < instructions.length
          ? Number(instructions[index + 1]?.routeOffsetInMeters ?? currentOffset)
          : totalLength;
      return {
        instruction: inst.message || "Continue",
        distanceMeters: Math.max(0, nextOffset - currentOffset),
        durationSeconds:
          typeof inst.travelTimeInSeconds === "number"
            ? inst.travelTimeInSeconds
            : undefined,
        location: inst.point
          ? { lat: inst.point.latitude, lng: inst.point.longitude }
          : undefined,
      };
    });

    return {
      distanceMeters: totalLength,
      durationSeconds: Number(route.summary?.travelTimeInSeconds ?? 0),
      geometry: {
        type: "LineString",
        coordinates:
          points.length >= 2
            ? points
            : [
                [start.lng, start.lat],
                [end.lng, end.lat],
              ],
      },
      steps,
      provider: this.name,
    };
  }
}
