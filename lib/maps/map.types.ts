export type LatLng = {
  lat: number;
  lng: number;
};

export type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  confidence?: number;
  provider?: string;
};

export type RouteStep = {
  instruction: string;
  distanceMeters: number;
  durationSeconds?: number;
  location?: LatLng;
};

export type RouteResult = {
  distanceMeters: number;
  durationSeconds: number;
  geometry: {
    type: "LineString";
    coordinates: Array<[number, number]>;
  };
  steps: RouteStep[];
  provider?: string;
};
