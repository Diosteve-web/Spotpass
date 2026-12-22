import type { MapStrategy } from "./map.strategy";
import type { LatLng, Place, RouteResult, RouteStep } from "./map.types";

type GeoapifyFeature = {
  properties?: {
    place_id?: string;
    name?: string;
    address_line1?: string;
    formatted?: string;
    lat?: number;
    lon?: number;
    rank?: { confidence?: number };
    distance?: number;
    time?: number;
    legs?: Array<{
      steps?: Array<{
        instruction?: { text?: string };
        distance?: number;
        time?: number;
        from_index?: number;
      }>;
    }>;
  };
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
};

export class GeoapifyStrategy implements MapStrategy {
  name = "geoapify";

  private getApiKey() {
    const key = process.env.GEOAPIFY_API_KEY;
    if (!key) throw new Error("GEOAPIFY_API_KEY is not configured.");
    return key;
  }

  async searchPlaces(query: string, near?: LatLng): Promise<Place[]> {
    const apiKey = this.getApiKey();
    const bias = near ? `&bias=proximity:${near.lng},${near.lat}` : "";
    const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(
      query,
    )}&filter=countrycode:ng${bias}&limit=5&apiKey=${apiKey}`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Geoapify search failed: ${res.status}`);

    const data = (await res.json()) as { features?: GeoapifyFeature[] };
    return (data.features ?? [])
      .filter((f) => f.properties?.lat !== undefined && f.properties?.lon !== undefined)
      .map((f) => ({
        id: f.properties?.place_id || `${f.properties?.lat},${f.properties?.lon}`,
        name: f.properties?.name || f.properties?.address_line1 || "Unknown place",
        address: f.properties?.formatted || "",
        lat: Number(f.properties?.lat),
        lng: Number(f.properties?.lon),
        confidence: f.properties?.rank?.confidence,
        provider: this.name,
      }));
  }

  async reverseGeocode(lat: number, lng: number): Promise<Place | null> {
    const apiKey = this.getApiKey();
    const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&apiKey=${apiKey}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;

    const data = (await res.json()) as { features?: GeoapifyFeature[] };
    const f = data.features?.[0];
    if (!f?.properties) return null;

    return {
      id: f.properties.place_id || `${lat},${lng}`,
      name: f.properties.name || f.properties.address_line1 || "Selected location",
      address: f.properties.formatted || "",
      lat: Number(f.properties.lat ?? lat),
      lng: Number(f.properties.lon ?? lng),
      provider: this.name,
    };
  }

  async getRoute(
    start: LatLng,
    end: LatLng,
    mode: "walk" | "drive" = "walk",
  ): Promise<RouteResult> {
    const apiKey = this.getApiKey();
    const modeParam = mode === "walk" ? "walk" : "drive";
    const url = `https://api.geoapify.com/v1/routing?waypoints=${start.lat},${start.lng}|${end.lat},${end.lng}&mode=${modeParam}&apiKey=${apiKey}`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Geoapify route failed: ${res.status}`);

    const data = (await res.json()) as { features?: GeoapifyFeature[] };
    const feature = data.features?.[0];
    if (!feature?.properties || !feature.geometry) {
      throw new Error("Geoapify returned no route.");
    }

    const rawCoords = feature.geometry.coordinates;
    const flatCoords: Array<[number, number]> =
      feature.geometry.type === "MultiLineString" && Array.isArray(rawCoords)
        ? (rawCoords as Array<Array<[number, number]>>).flat()
        : Array.isArray(rawCoords)
          ? (rawCoords as Array<[number, number]>)
          : [
              [start.lng, start.lat],
              [end.lng, end.lat],
            ];

    const steps: RouteStep[] = (feature.properties.legs?.[0]?.steps ?? []).map(
      (s) => {
        const idx = typeof s.from_index === "number" ? s.from_index : -1;
        const coord = idx >= 0 && idx < flatCoords.length ? flatCoords[idx] : null;
        return {
          instruction: s.instruction?.text || "Continue straight",
          distanceMeters: Number(s.distance ?? 0),
          durationSeconds:
            typeof s.time === "number" ? Math.round(s.time) : undefined,
          location: coord ? { lat: coord[1], lng: coord[0] } : undefined,
        };
      },
    );

    return {
      distanceMeters: Number(feature.properties.distance ?? 0),
      durationSeconds: Number(feature.properties.time ?? 0),
      geometry: {
        type: "LineString",
        coordinates: flatCoords,
      },
      steps,
      provider: this.name,
    };
  }
}
