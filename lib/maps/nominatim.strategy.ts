import type { MapStrategy } from "./map.strategy";
import type { LatLng, Place, RouteResult } from "./map.types";

type NominatimItem = {
  place_id?: number;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
};

export class NominatimStrategy implements MapStrategy {
  name = "nominatim";

  async searchPlaces(query: string): Promise<Place[]> {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      query,
    )}&countrycodes=ng&format=json&limit=5`;

    const res = await fetch(url, {
      headers: { "User-Agent": "SpotPass/1.0 (campus-events)" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Nominatim search failed: ${res.status}`);

    const data = (await res.json()) as NominatimItem[];
    return data
      .filter((item) => item.lat && item.lon)
      .map((item) => ({
        id: String(item.place_id ?? `${item.lat},${item.lon}`),
        name: item.name || item.display_name?.split(",")[0] || "Place",
        address: item.display_name || "",
        lat: Number(item.lat),
        lng: Number(item.lon),
        provider: this.name,
      }));
  }

  async reverseGeocode(lat: number, lng: number): Promise<Place | null> {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "SpotPass/1.0 (campus-events)" },
      cache: "no-store",
    });
    if (!res.ok) return null;

    const item = (await res.json()) as NominatimItem;
    if (!item.display_name) return null;

    return {
      id: String(item.place_id ?? `${lat},${lng}`),
      name: item.name || item.display_name.split(",")[0] || "Location",
      address: item.display_name,
      lat,
      lng,
      provider: this.name,
    };
  }

  async getRoute(): Promise<RouteResult> {
    throw new Error("Nominatim only supports geocoding, not routing.");
  }
}
