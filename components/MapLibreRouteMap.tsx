"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  StyleSpecification,
} from "maplibre-gl";

type MapLibreModule = typeof import("maplibre-gl");
type GeoJSONData = Exclude<Parameters<GeoJSONSource["setData"]>[0], string>;
type BaseStyle = "map" | "satellite";

export type MapPoint = {
  lat: number;
  lng: number;
  label: string;
};

type MapLibreRouteMapProps = {
  userPoint: MapPoint | null;
  venuePoint: MapPoint;
  routeCoords?: Array<[number, number]>;
  heightClass?: string;
};

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY?.trim() || null;
const STYLE_IDS: Record<BaseStyle, string> = {
  map: "streets-v2",
  satellite: "hybrid",
};

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    carto: {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors, © CARTO",
    },
  },
  layers: [{ id: "carto", type: "raster", source: "carto" }],
};

function getStyle(
  base: BaseStyle,
  useFallback: boolean,
): string | StyleSpecification {
  if (!MAPTILER_KEY || useFallback) return FALLBACK_STYLE;

  const styleUrl = new URL(
    `https://api.maptiler.com/maps/${STYLE_IDS[base]}/style.json`,
  );
  styleUrl.searchParams.set("key", MAPTILER_KEY);
  return styleUrl.toString();
}

function createPin(color: string, ring: string) {
  const element = document.createElement("div");
  element.style.cssText = `width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 0 0 4px ${ring};cursor:pointer;`;
  return element;
}

function createPopupContent(title: string, label: string) {
  const wrapper = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = title;
  wrapper.append(
    heading,
    document.createElement("br"),
    document.createTextNode(label),
  );
  return wrapper;
}

export default function MapLibreRouteMap({
  userPoint,
  venuePoint,
  routeCoords,
  heightClass = "h-72",
}: MapLibreRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initialCenter = useRef<[number, number]>([
    venuePoint.lng,
    venuePoint.lat,
  ]);
  const fallbackApplied = useRef(!MAPTILER_KEY);
  const appliedStyleKey = useRef(MAPTILER_KEY ? "map" : "fallback");
  const [mapState, setMapState] = useState<{
    lib: MapLibreModule;
    map: MapLibreMap;
  } | null>(null);
  const [base, setBase] = useState<BaseStyle>("map");
  const [is3D, setIs3D] = useState(false);
  const [fallbackStyle, setFallbackStyle] = useState(!MAPTILER_KEY);
  const [mapMessage, setMapMessage] = useState<string | null>(
    MAPTILER_KEY ? null : "Using a free map. MapTiler enables satellite and 3D.",
  );

  const userLat = userPoint?.lat;
  const userLng = userPoint?.lng;
  const userLabel = userPoint?.label ?? "";
  const venueLat = venuePoint.lat;
  const venueLng = venuePoint.lng;
  const venueLabel = venuePoint.label;
  const routeKey = JSON.stringify(routeCoords ?? []);

  useEffect(() => {
    let disposed = false;
    let map: MapLibreMap | null = null;

    import("maplibre-gl")
      .then((module) => {
        const lib = module;
        const container = containerRef.current;
        if (disposed || !container) return;

        lib.setWorkerUrl(
          new URL("/vendor/maplibre-gl-worker.mjs", window.location.origin).href,
        );

        const created = new lib.Map({
          container,
          style: getStyle("map", !MAPTILER_KEY),
          center: initialCenter.current,
          zoom: 14,
          scrollZoom: false,
          maxPitch: 75,
        });
        created.addControl(
          new lib.NavigationControl({ visualizePitch: true }),
          "top-right",
        );

        created.on("error", (event) => {
          const errorMessage =
            event.error instanceof Error ? event.error.message : "Unknown map error";
          const safeMessage = MAPTILER_KEY
            ? errorMessage
                .replaceAll(MAPTILER_KEY, "[redacted]")
                .replaceAll(encodeURIComponent(MAPTILER_KEY), "[redacted]")
            : errorMessage;
          console.error("MapLibre map resource error.", safeMessage);

          if (!fallbackApplied.current && MAPTILER_KEY) {
            fallbackApplied.current = true;
            appliedStyleKey.current = "fallback";
            setFallbackStyle(true);
            setMapMessage("MapTiler could not load. Showing a free fallback map.");
            created.setStyle(FALLBACK_STYLE);
          } else {
            setMapMessage("Some map tiles could not be loaded. Check your connection.");
          }
        });

        map = created;
        setMapState({ lib, map: created });
      })
      .catch((error: unknown) => {
        console.error("Could not load the event map.", error);
        setMapMessage("The map could not be loaded. Please refresh and try again.");
      });

    return () => {
      disposed = true;
      map?.remove();
    };
  }, []);

  useEffect(() => {
    if (!mapState) return;
    const styleKey = fallbackStyle ? "fallback" : base;
    if (appliedStyleKey.current === styleKey) return;
    appliedStyleKey.current = styleKey;
    mapState.map.setStyle(getStyle(base, fallbackStyle));
  }, [mapState, base, fallbackStyle]);

  useEffect(() => {
    if (!mapState) return;
    const { lib, map } = mapState;
    const markers: MapLibreMarker[] = [];
    const bounds = new lib.LngLatBounds(
      [venueLng, venueLat],
      [venueLng, venueLat],
    );
    const hasUser = userLat !== undefined && userLng !== undefined;

    if (hasUser) {
      markers.push(
        new lib.Marker({
          element: createPin("#0FA958", "rgba(15,169,88,0.28)"),
        })
          .setLngLat([userLng, userLat])
          .setPopup(
            new lib.Popup({ offset: 14 }).setDOMContent(
              createPopupContent("Your current location", userLabel),
            ),
          )
          .addTo(map),
      );
      bounds.extend([userLng, userLat]);
    }

    markers.push(
      new lib.Marker({
        element: createPin("#06301C", "rgba(6,48,28,0.25)"),
      })
        .setLngLat([venueLng, venueLat])
        .setPopup(
          new lib.Popup({ offset: 14 }).setDOMContent(
            createPopupContent("Event venue", venueLabel),
          ),
        )
        .addTo(map),
    );

    const route: Array<[number, number]> = JSON.parse(routeKey);
    route.forEach(([latitude, longitude]) =>
      bounds.extend([longitude, latitude]),
    );

    if (!hasUser && route.length <= 1) {
      map.jumpTo({ center: [venueLng, venueLat], zoom: 15 });
    } else {
      map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 0 });
    }

    return () => markers.forEach((marker) => marker.remove());
  }, [
    mapState,
    userLat,
    userLng,
    userLabel,
    venueLat,
    venueLng,
    venueLabel,
    routeKey,
  ]);

  useEffect(() => {
    if (!mapState) return;
    const { map } = mapState;
    const route: Array<[number, number]> = JSON.parse(routeKey);
    const hasUser = userLat !== undefined && userLng !== undefined;
    const line: Array<[number, number]> =
      route.length > 1
        ? route
        : hasUser
          ? [
              [userLat, userLng],
              [venueLat, venueLng],
            ]
          : [];
    const lineColor = base === "satellite" ? "#3DF2A0" : "#06301C";

    const applyStyleLayers = () => {
      if (!map.isStyleLoaded()) return;

      if (is3D && MAPTILER_KEY && !fallbackStyle) {
        if (!map.getSource("terrain-dem")) {
          map.addSource("terrain-dem", {
            type: "raster-dem",
            url: `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${MAPTILER_KEY}`,
          });
        }
        map.setTerrain({ source: "terrain-dem", exaggeration: 1 });

        if (
          base === "map" &&
          map.getSource("openmaptiles") &&
          !map.getLayer("buildings-3d")
        ) {
          map.addLayer({
            id: "buildings-3d",
            type: "fill-extrusion",
            source: "openmaptiles",
            "source-layer": "building",
            minzoom: 14,
            paint: {
              "fill-extrusion-color": "#cfd8d3",
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
              "fill-extrusion-base": [
                "coalesce",
                ["get", "render_min_height"],
                0,
              ],
              "fill-extrusion-opacity": 0.85,
            },
          });
        }
      } else {
        map.setTerrain(null);
        if (map.getLayer("buildings-3d")) {
          map.removeLayer("buildings-3d");
        }
        if (map.getSource("terrain-dem")) {
          map.removeSource("terrain-dem");
        }
      }

      const data: GeoJSONData =
        line.length > 1
          ? {
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: line.map(([latitude, longitude]) => [
                  longitude,
                  latitude,
                ]),
              },
            }
          : { type: "FeatureCollection", features: [] };

      const source = map.getSource("route") as GeoJSONSource | undefined;
      if (source) {
        source.setData(data);
      } else {
        map.addSource("route", { type: "geojson", data });
      }

      if (map.getLayer("route-line")) {
        map.setPaintProperty("route-line", "line-color", lineColor);
      } else {
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": lineColor,
            "line-width": 4,
            "line-dasharray": [2, 2],
          },
        });
      }
    };

    const handleStyleLoad = () => {
      try {
        applyStyleLayers();
      } catch (error) {
        console.error("Could not update event map layers.", error);
      }
    };

    handleStyleLoad();
    map.on("style.load", handleStyleLoad);
    return () => {
      map.off("style.load", handleStyleLoad);
    };
  }, [
    mapState,
    base,
    is3D,
    fallbackStyle,
    routeKey,
    userLat,
    userLng,
    venueLat,
    venueLng,
  ]);

  useEffect(() => {
    if (!mapState) return;
    mapState.map.easeTo({
      pitch: is3D ? 60 : 0,
      bearing: is3D ? -20 : 0,
      duration: 500,
    });
  }, [mapState, is3D, base]);

  const controlClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
      active
        ? "bg-[#06301C] text-white dark:bg-[#0FA958] dark:text-[#04200F]"
        : "text-[#06301C] hover:bg-[#E3F3E9] dark:text-white dark:hover:bg-white/10"
    }`;
  const mapTilerHint = MAPTILER_KEY
    ? fallbackStyle
      ? "MapTiler is unavailable; reload after checking the key and allowed origins."
      : undefined
    : "Add NEXT_PUBLIC_MAPTILER_KEY to enable satellite and 3D terrain";

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#DCE8E0] bg-[#EEF5F0] dark:border-white/10 ${heightClass}`}
    >
      <div ref={containerRef} className="z-0 h-full w-full" />
      <div className="absolute left-3 top-3 z-10 flex items-center gap-2">
        <div className="flex rounded-full bg-white p-1 shadow-md dark:bg-[#10251a]">
          <button
            type="button"
            onClick={() => setBase("map")}
            aria-pressed={base === "map"}
            className={controlClass(base === "map")}
          >
            Map
          </button>
          <button
            type="button"
            onClick={() => setBase("satellite")}
            aria-pressed={base === "satellite"}
            disabled={!MAPTILER_KEY || fallbackStyle}
            title={mapTilerHint}
            className={controlClass(base === "satellite")}
          >
            Satellite
          </button>
        </div>
        <button
          type="button"
          onClick={() => setIs3D((current) => !current)}
          aria-pressed={is3D}
          disabled={!MAPTILER_KEY || fallbackStyle}
          title={mapTilerHint}
          className={`${controlClass(is3D)} bg-white shadow-md dark:bg-[#10251a]`}
        >
          3D
        </button>
      </div>
      {mapMessage && (
        <p
          role="status"
          className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-lg bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow dark:bg-[#10251a]/95 dark:text-white/80"
        >
          {mapMessage}
        </p>
      )}
    </div>
  );
}
