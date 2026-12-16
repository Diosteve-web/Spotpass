"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";

/* Same props as before, so EventDetailClient does not need to change.

   Why this is not react-leaflet: react-leaflet builds the map during render and
   keeps it in React state. React 19 / Next 16 mount, unmount and re-mount
   components (Strict Mode in dev, and hiding/showing pages with Cache
   Components). The old map gets destroyed while react-leaflet still points at
   it, which causes:
     - "Map container is being reused by another instance"
     - "Cannot read properties of undefined (reading 'appendChild')"
   Here the map is created inside an effect and removed in its cleanup, so every
   mount gets a fresh map. Leaflet is imported inside the effect, so it never
   runs on the server. */

type LeafletModule = typeof import("leaflet");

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

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;

const TILE_URL = MAPTILER_KEY
  ? `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`
  : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

const ATTRIBUTION = MAPTILER_KEY
  ? '&copy; <a href="https://www.maptiler.com/">MapTiler</a>'
  : '&copy; <a href="https://carto.com/">CARTO</a>';

function pinIcon(L: LeafletModule, color: string, ringColor: string) {
  return L.divIcon({
    className: "spotpass-map-pin",
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 0 0 4px ${ringColor};"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

// Built with DOM nodes (not an HTML string) so a label can never inject markup
function popupContent(title: string, label: string) {
  const wrapper = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = title;
  wrapper.append(
    strong,
    document.createElement("br"),
    document.createTextNode(label),
  );
  return wrapper;
}

export default function LeafletRouteMap({
  userPoint,
  venuePoint,
  routeCoords,
  heightClass = "h-56",
}: LeafletRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mapState, setMapState] = useState<{
    L: LeafletModule;
    map: LeafletMap;
  } | null>(null);

  // Plain values, so the drawing effect only re-runs when something really changed
  const userLat = userPoint?.lat;
  const userLng = userPoint?.lng;
  const userLabel = userPoint?.label ?? "";
  const venueLat = venuePoint.lat;
  const venueLng = venuePoint.lng;
  const venueLabel = venuePoint.label;
  const routeKey = JSON.stringify(routeCoords ?? []);

  const initialView = useRef<[number, number]>([venueLat, venueLng]);

  // 1) Create the map once per mount, and remove it on unmount
  useEffect(() => {
    let disposed = false;
    let map: LeafletMap | null = null;

    import("leaflet")
      .then((L) => {
        const container = containerRef.current;
        if (disposed || !container) return;

        const created = L.map(container, { scrollWheelZoom: false }).setView(
          initialView.current,
          14,
        );
        L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(
          created,
        );

        map = created;
        setMapState({ L, map: created });
      })
      .catch((error) => console.error("Could not load the map", error));

    return () => {
      disposed = true;
      map?.remove();
      setMapState(null);
    };
  }, []);

  // 2) Draw the markers and the route whenever the data changes
  useEffect(() => {
    if (!mapState) return;
    const { L, map } = mapState;

    map.invalidateSize();
    const layer = L.layerGroup().addTo(map);

    const points: Array<[number, number]> = [[venueLat, venueLng]];
    const hasUser = userLat !== undefined && userLng !== undefined;

    if (hasUser) {
      L.marker([userLat, userLng], {
        icon: pinIcon(L, "#0FA958", "rgba(15,169,88,0.28)"),
      })
        .bindPopup(popupContent("Your current location", userLabel))
        .addTo(layer);
      points.push([userLat, userLng]);
    }

    L.marker([venueLat, venueLng], {
      icon: pinIcon(L, "#06301C", "rgba(6,48,28,0.25)"),
    })
      .bindPopup(popupContent("Event Venue", venueLabel))
      .addTo(layer);

    const route: Array<[number, number]> = JSON.parse(routeKey);
    const line: Array<[number, number]> =
      route.length > 1
        ? route
        : hasUser
          ? [
              [userLat, userLng],
              [venueLat, venueLng],
            ]
          : [];

    if (line.length > 1) {
      L.polyline(line, {
        color: "#06301C",
        weight: 3,
        dashArray: "6 6",
      }).addTo(layer);
    }

    if (route.length > 1) points.push(...route);

    if (points.length === 1) {
      map.setView(points[0], 15);
    } else {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 16 });
    }

    return () => {
      layer.remove();
    };
  }, [mapState, userLat, userLng, userLabel, venueLat, venueLng, venueLabel, routeKey]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#DCE8E0] bg-[#EEF5F0] dark:border-white/10 ${heightClass}`}
    >
      <div ref={containerRef} className="z-0 h-full w-full" />
    </div>
  );
}