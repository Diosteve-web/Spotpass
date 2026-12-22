import { askAI } from "@/lib/aiRouter";
import { GeoapifyStrategy } from "./geoapify.strategy";
import type { MapStrategy } from "./map.strategy";
import type { LatLng, Place, RouteResult } from "./map.types";
import { NominatimStrategy } from "./nominatim.strategy";
import { TomTomStrategy } from "./tomtom.strategy";

const geoapify = new GeoapifyStrategy();
const tomtom = new TomTomStrategy();
const nominatim = new NominatimStrategy();

export function getMapStrategy(): MapStrategy {
  const provider = (process.env.MAP_PROVIDER || "geoapify").toLowerCase();
  if (provider === "tomtom") return tomtom;
  return geoapify;
}

function getFallbackStrategies(primary: MapStrategy): MapStrategy[] {
  const all: MapStrategy[] = [geoapify, tomtom, nominatim];
  return all.filter((strategy) => strategy.name !== primary.name);
}

export async function searchPlacesWithFallback(
  query: string,
  near?: LatLng,
): Promise<Place[]> {
  const primary = getMapStrategy();
  const candidates = [primary, ...getFallbackStrategies(primary)];

  for (const strategy of candidates) {
    try {
      const results = await strategy.searchPlaces(query, near);
      if (results.length > 0) return results;
    } catch (error) {
      console.warn(`Map search failed on ${strategy.name}:`, error);
    }
  }

  // AI-assisted query normalization fallback for vague Nigerian venue names
  try {
    const normalized = await askAI({
      messages: [
        {
          role: "system",
          content:
            "Normalize a Nigerian venue or landmark search query into a short, clean address/landmark string (max 8 words). Return only the cleaned query.",
        },
        { role: "user", content: query },
      ],
    });
    if (normalized && normalized !== query) {
      for (const strategy of candidates) {
        try {
          const results = await strategy.searchPlaces(normalized, near);
          if (results.length > 0) return results;
        } catch {
          // continue
        }
      }
    }
  } catch {
    // AI fallback optional
  }

  return [];
}

export async function reverseGeocodeWithFallback(
  lat: number,
  lng: number,
): Promise<Place | null> {
  const primary = getMapStrategy();
  const candidates = [primary, ...getFallbackStrategies(primary)];

  for (const strategy of candidates) {
    try {
      const place = await strategy.reverseGeocode(lat, lng);
      if (place) return place;
    } catch (error) {
      console.warn(`Reverse geocode failed on ${strategy.name}:`, error);
    }
  }

  return null;
}

export async function getRouteWithFallback(
  start: LatLng,
  end: LatLng,
  mode: "walk" | "drive" = "walk",
): Promise<RouteResult> {
  const primary = getMapStrategy();
  const routingCandidates = [primary, geoapify, tomtom].filter(
    (item, index, arr) => arr.findIndex((s) => s.name === item.name) === index,
  );

  let lastError: unknown = null;
  for (const strategy of routingCandidates) {
    try {
      return await strategy.getRoute(start, end, mode);
    } catch (error) {
      lastError = error;
      console.warn(`Routing failed on ${strategy.name}:`, error);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All map routing providers failed.");
}
