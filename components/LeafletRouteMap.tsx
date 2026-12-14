"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";

export type MapPoint = {
  lat: number;
  lng: number;
  label: string;
};

type LeafletRouteMapProps = {
  userPoint: MapPoint | null;
  venuePoint: MapPoint;
  routeCoords?: Array<[number, number]>;
  heightClass?: string;
};

function createPinIcon(color: string, ringColor: string) {
  return L.divIcon({
    className: "spotpass-map-pin",
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 0 0 4px ${ringColor};"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

const userIcon = createPinIcon("#0FA958", "rgba(15,169,88,0.28)");
const venueIcon = createPinIcon("#06301C", "rgba(6,48,28,0.25)");

function FitMapBounds({
  userPoint,
  venuePoint,
  routeCoords,
}: {
  userPoint: MapPoint | null;
  venuePoint: MapPoint;
  routeCoords?: Array<[number, number]>;
}) {
  const map = useMap();

  useEffect(() => {
    const points: Array<[number, number]> = [[venuePoint.lat, venuePoint.lng]];
    if (userPoint) {
      points.push([userPoint.lat, userPoint.lng]);
    }
    if (routeCoords && routeCoords.length > 1) {
      for (const coord of routeCoords) {
        points.push(coord);
      }
    }

    if (points.length === 1) {
      map.setView(points[0], 15);
    } else {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 16 });
    }
  }, [map, userPoint, venuePoint, routeCoords]);

  return null;
}

export default function LeafletRouteMap({
  userPoint,
  venuePoint,
  routeCoords,
  heightClass = "h-56",
}: LeafletRouteMapProps) {
  const mapTilerKey = process.env.NEXT_PUBLIC_MAPTILER_KEY;
  const tileUrl = mapTilerKey
    ? `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${mapTilerKey}`
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

  const attribution = mapTilerKey
    ? '&copy; <a href="https://www.maptiler.com/">MapTiler</a>'
    : '&copy; <a href="https://carto.com/">CARTO</a>';

  const polylinePositions: Array<[number, number]> =
    routeCoords && routeCoords.length > 1
      ? routeCoords
      : userPoint
        ? [
            [userPoint.lat, userPoint.lng],
            [venuePoint.lat, venuePoint.lng],
          ]
        : [];

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#DCE8E0] bg-[#EEF5F0] dark:border-white/10 ${heightClass}`}
    >
      <MapContainer
        center={[venuePoint.lat, venuePoint.lng]}
        zoom={14}
        scrollWheelZoom={false}
        className="h-full w-full z-0"
      >
        <TileLayer url={tileUrl} attribution={attribution} />
        <FitMapBounds
          userPoint={userPoint}
          venuePoint={venuePoint}
          routeCoords={routeCoords}
        />

        {userPoint && (
          <Marker position={[userPoint.lat, userPoint.lng]} icon={userIcon}>
            <Popup>
              <strong>Your current location</strong>
              <br />
              {userPoint.label}
            </Popup>
          </Marker>
        )}

        <Marker position={[venuePoint.lat, venuePoint.lng]} icon={venueIcon}>
          <Popup>
            <strong>Event Venue</strong>
            <br />
            {venuePoint.label}
          </Popup>
        </Marker>

        {polylinePositions.length > 1 && (
          <Polyline
            positions={polylinePositions}
            pathOptions={{
              color: "#06301C",
              weight: 3,
              dashArray: "6 6",
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
