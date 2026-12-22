import type { LatLng, Place, RouteResult } from "./map.types";

export interface MapStrategy {
  name: string;
  searchPlaces(query: string, near?: LatLng): Promise<Place[]>;
  reverseGeocode(lat: number, lng: number): Promise<Place | null>;
  getRoute(
    start: LatLng,
    end: LatLng,
    mode?: "walk" | "drive",
  ): Promise<RouteResult>;
}
