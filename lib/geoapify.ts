import { createHmac, timingSafeEqual } from "node:crypto";
import axios from "axios";

const DEFAULT_BOUNDS = {
  minLongitude: 2.65,
  minLatitude: 4.2,
  maxLongitude: 14.7,
  maxLatitude: 13.9,
};

export type PlaceSelection = {
  placeId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  selectionToken: string;
};

type Bounds = typeof DEFAULT_BOUNDS;
type GeoapifyFeature = {
  properties?: {
    place_id?: unknown;
    name?: unknown;
    address_line1?: unknown;
    formatted?: unknown;
    lat?: unknown;
    lon?: unknown;
  };
};

function getGeoapifyConfig() {
  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (!apiKey) throw new Error("GEOAPIFY_API_KEY is not configured.");

  const configuredBounds = process.env.GEOAPIFY_BOUNDS;
  if (!configuredBounds) return { apiKey, bounds: DEFAULT_BOUNDS };

  const values = configuredBounds.split(",").map((value) => Number(value.trim()));
  if (
    values.length !== 4 ||
    values.some((value) => !Number.isFinite(value)) ||
    values[0] < -180 ||
    values[0] > 180 ||
    values[2] < -180 ||
    values[2] > 180 ||
    values[1] < -90 ||
    values[1] > 90 ||
    values[3] < -90 ||
    values[3] > 90 ||
    values[0] >= values[2] ||
    values[1] >= values[3]
  ) {
    throw new Error("GEOAPIFY_BOUNDS must be minLongitude,minLatitude,maxLongitude,maxLatitude.");
  }

  return {
    apiKey,
    bounds: {
      minLongitude: values[0],
      minLatitude: values[1],
      maxLongitude: values[2],
      maxLatitude: values[3],
    },
  };
}

function isWithinBounds(longitude: number, latitude: number, bounds: Bounds) {
  return (
    longitude >= bounds.minLongitude &&
    longitude <= bounds.maxLongitude &&
    latitude >= bounds.minLatitude &&
    latitude <= bounds.maxLatitude
  );
}

export function isGeoapifyCoordinateWithinBounds(longitude: number, latitude: number) {
  const { bounds } = getGeoapifyConfig();
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    isWithinBounds(longitude, latitude, bounds)
  );
}

export function getGeoapifyApiKey() {
  return getGeoapifyConfig().apiKey;
}

function selectionPayload(place: Omit<PlaceSelection, "selectionToken">) {
  return JSON.stringify([
    place.placeId,
    place.name,
    place.address,
    place.latitude,
    place.longitude,
  ]);
}

function signSelection(place: Omit<PlaceSelection, "selectionToken">, secret: string) {
  return createHmac("sha256", secret).update(selectionPayload(place)).digest("base64url");
}

export async function searchGeoapifyPlaces(query: string): Promise<PlaceSelection[]> {
  const { apiKey, bounds } = getGeoapifyConfig();
  const response = await axios.get<{ features?: GeoapifyFeature[] }>(
    "https://api.geoapify.com/v1/geocode/autocomplete",
    {
      params: {
        text: query,
        filter: `rect:${bounds.minLongitude},${bounds.minLatitude},${bounds.maxLongitude},${bounds.maxLatitude}`,
        limit: 8,
        format: "geojson",
        apiKey,
      },
      timeout: 8000,
    },
  );

  return (response.data.features || [])
    .map((feature) => {
      const properties = feature.properties;
      const placeId = typeof properties?.place_id === "string" ? properties.place_id : "";
      const address = typeof properties?.formatted === "string" ? properties.formatted : "";
      const latitude = Number(properties?.lat);
      const longitude = Number(properties?.lon);
      if (
        !placeId ||
        !address ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !isWithinBounds(longitude, latitude, bounds)
      ) {
        return null;
      }

      const name =
        (typeof properties?.name === "string" && properties.name) ||
        (typeof properties?.address_line1 === "string" && properties.address_line1) ||
        address;
      const place = { placeId, name, address, latitude, longitude };
      return { ...place, selectionToken: signSelection(place, apiKey) };
    })
    .filter((place): place is PlaceSelection => place !== null);
}

export function verifyPlaceSelection(place: PlaceSelection) {
  const { apiKey, bounds } = getGeoapifyConfig();
  if (
    !place.placeId ||
    !place.name ||
    !place.address ||
    !Number.isFinite(place.latitude) ||
    !Number.isFinite(place.longitude) ||
    !isWithinBounds(place.longitude, place.latitude, bounds)
  ) {
    return false;
  }

  const expected = Buffer.from(signSelection(place, apiKey));
  const actual = Buffer.from(place.selectionToken);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
