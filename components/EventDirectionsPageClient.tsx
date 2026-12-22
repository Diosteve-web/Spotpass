"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import {
  Car,
  Compass,
  Footprints,
  LoaderCircle,
  MapPin,
  Search,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { MapPoint } from "@/components/LeafletRouteMap";
import { useUserLocation } from "@/hooks/useUserLocation";
import type { Place, RouteResult } from "@/lib/maps/map.types";
import {
  isSupported as isTtsSupported,
  speakStep,
  speakText,
  stopSpeaking,
} from "@/lib/ttsNavigator";

const LeafletRouteMap = dynamic(() => import("@/components/LeafletRouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] items-center justify-center rounded-3xl border border-[#DCE8E0] bg-[#EEF5F0] text-sm font-medium text-slate-500">
      Loading interactive MapTiler map...
    </div>
  ),
});

type EventDirectionsPageClientProps = {
  eventId: string;
  eventTitle: string;
  venueName: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
};

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function minDistanceToRouteMeters(
  point: { lat: number; lng: number },
  coords: Array<[number, number]>,
): number {
  if (coords.length === 0) return 0;
  let min = Infinity;
  for (const [lng, lat] of coords) {
    const d = haversineMeters(point.lat, point.lng, lat, lng);
    if (d < min) min = d;
  }
  return min;
}

export default function EventDirectionsPageClient({
  eventTitle,
  venueName,
  location,
  latitude,
  longitude,
}: EventDirectionsPageClientProps) {
  const venueLat = latitude ?? 6.4281;
  const venueLng = longitude ?? 3.4219;
  const venuePoint: MapPoint = {
    lat: venueLat,
    lng: venueLng,
    label: venueName || location || eventTitle,
  };

  const {
    location: gpsLocation,
    accuracy,
    error: gpsError,
    loading: gpsLoading,
  } = useUserLocation();

  const [manualStart, setManualStart] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);

  const [mode, setMode] = useState<"walk" | "drive">("walk");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState("");

  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const lastRouteOriginRef = useRef<{ lat: number; lng: number } | null>(null);
  const reroutingRef = useRef(false);

  const activeStart = useMemo(
    () =>
      manualStart
        ? { lat: manualStart.lat, lng: manualStart.lng, label: manualStart.label }
        : gpsLocation
          ? {
              lat: gpsLocation.lat,
              lng: gpsLocation.lng,
              label: accuracy ? `GPS (±${accuracy}m)` : "Your current GPS location",
            }
          : null,
    [manualStart, gpsLocation, accuracy],
  );

  const calculateRoute = useCallback(
    async (start: { lat: number; lng: number }, travelMode: "walk" | "drive") => {
      setLoadingRoute(true);
      setRouteError("");
      try {
        const { data } = await axios.post<{ route: RouteResult }>(
          "/api/navigation/route",
          {
            start: { lat: start.lat, lng: start.lng },
            end: { lat: venueLat, lng: venueLng },
            mode: travelMode,
          },
        );
        setRoute(data.route);
        setCurrentStepIndex(0);
        lastRouteOriginRef.current = { lat: start.lat, lng: start.lng };
        return data.route;
      } catch (err) {
        if (axios.isAxiosError<{ error?: string }>(err)) {
          setRouteError(err.response?.data?.error || "Could not calculate route.");
        } else {
          setRouteError("Could not calculate route.");
        }
        return null;
      } finally {
        setLoadingRoute(false);
      }
    },
    [venueLat, venueLng],
  );

  // Automatically calculate route once GPS or manual start is available
  useEffect(() => {
    if (!activeStart) return;
    if (
      lastRouteOriginRef.current &&
      haversineMeters(
        lastRouteOriginRef.current.lat,
        lastRouteOriginRef.current.lng,
        activeStart.lat,
        activeStart.lng,
      ) < 25
    ) {
      return;
    }
    void calculateRoute(activeStart, mode);
  }, [activeStart, mode, calculateRoute]);

  // Live step advancement & off-route (>40m) recalculation
  useEffect(() => {
    if (!gpsLocation || manualStart || !route) return;

    const steps = route.steps;
    if (steps.length > 0 && currentStepIndex + 1 < steps.length) {
      const nextStep = steps[currentStepIndex + 1];
      if (nextStep?.location) {
        const distToNext = haversineMeters(
          gpsLocation.lat,
          gpsLocation.lng,
          nextStep.location.lat,
          nextStep.location.lng,
        );
        if (distToNext <= 25) {
          const nextIdx = currentStepIndex + 1;
          window.setTimeout(() => {
            setCurrentStepIndex((current) => Math.max(current, nextIdx));
          }, 0);
          if (voiceEnabled) {
            speakStep(steps[nextIdx]);
          }
        }
      }
    }

    const offRouteDist = minDistanceToRouteMeters(
      gpsLocation,
      route.geometry.coordinates,
    );
    if (offRouteDist > 40 && !reroutingRef.current) {
      reroutingRef.current = true;
      if (voiceEnabled) {
        speakText("Rerouting...");
      }
      void calculateRoute(gpsLocation, mode).finally(() => {
        reroutingRef.current = false;
      });
    }
  }, [
    gpsLocation,
    manualStart,
    route,
    currentStepIndex,
    voiceEnabled,
    mode,
    calculateRoute,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  async function handleSearchStart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const { data } = await axios.get<{ places: Place[] }>(
        `/api/places/search?q=${encodeURIComponent(q)}`,
      );
      setSearchResults(data.places);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  function handleSelectManualStart(place: Place) {
    const start = { lat: place.lat, lng: place.lng, label: place.name };
    setManualStart(start);
    setSearchResults([]);
    setSearchQuery(place.address || place.name);
    void calculateRoute(start, mode);
  }

  function handleToggleVoice() {
    if (!isTtsSupported()) {
      setRouteError("Voice navigation is not supported in this browser.");
      return;
    }

    if (voiceEnabled) {
      stopSpeaking();
      setVoiceEnabled(false);
      return;
    }

    setVoiceEnabled(true);
    const step = route?.steps[currentStepIndex];
    if (step) {
      speakStep(step);
    } else if (route) {
      speakText(
        `Starting ${mode === "walk" ? "walking" : "driving"} navigation to ${venuePoint.label}.`,
      );
    } else {
      speakText("Voice navigation enabled. Waiting for route.");
    }
  }

  function handleModeChange(nextMode: "walk" | "drive") {
    setMode(nextMode);
    if (activeStart) {
      void calculateRoute(activeStart, nextMode);
    }
  }

  const remainingMeters = activeStart
    ? haversineMeters(activeStart.lat, activeStart.lng, venueLat, venueLng)
    : null;
  const displayDistanceKm = route
    ? (route.distanceMeters / 1000).toFixed(1)
    : remainingMeters !== null
      ? (remainingMeters / 1000).toFixed(1)
      : "—";
  const displayEtaMins = route
    ? Math.max(1, Math.round(route.durationSeconds / 60))
    : "—";

  const polylineCoords: Array<[number, number]> =
    route?.geometry.coordinates.map(([lng, lat]) => [lat, lng]) ?? [];

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join me at ${eventTitle} (${venuePoint.label}): https://www.google.com/maps/dir/?api=1&destination=${venueLat},${venueLng}`,
  )}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Card: Plan & Live Voice Navigation */}
      <section className="space-y-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
            Plan your route
          </h2>
          <div className="flex rounded-full bg-[#EEF5F0] p-1 dark:bg-white/5">
            <button
              type="button"
              onClick={() => handleModeChange("walk")}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                mode === "walk"
                  ? "bg-[#06301C] text-white"
                  : "text-slate-600 dark:text-white/70"
              }`}
            >
              <Footprints size={12} />
              Walk
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("drive")}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                mode === "drive"
                  ? "bg-[#06301C] text-white"
                  : "text-slate-600 dark:text-white/70"
              }`}
            >
              <Car size={12} />
              Drive
            </button>
          </div>
        </div>

        {/* Manual Start Point Search + GPS Reset */}
        <form onSubmit={handleSearchStart} className="space-y-2">
          <label className="block text-xs font-semibold text-slate-500">
            Your starting point{" "}
            {gpsLoading && !manualStart ? "(detecting GPS...)" : ""}
          </label>
          <div className="flex gap-2">
            <div className="flex h-10 flex-1 items-center gap-2 rounded-2xl border border-[#DCE8E0] bg-[#F7FAF8] px-3 dark:border-white/10 dark:bg-white/5">
              <MapPin size={14} className="shrink-0 text-[#0FA958]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  gpsLocation && !manualStart
                    ? `GPS Active (${gpsLocation.lat.toFixed(4)}, ${gpsLocation.lng.toFixed(4)})`
                    : "Search landmark (e.g. OAU Main Gate)..."
                }
                className="min-w-0 flex-1 bg-transparent text-xs text-[#06301C] outline-none dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              aria-label="Search starting place"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#06301C]"
            >
              {searching ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <Search size={15} />
              )}
            </button>
            {manualStart && (
              <button
                type="button"
                onClick={() => {
                  setManualStart(null);
                  setSearchQuery("");
                }}
                title="Switch back to live GPS"
                className="flex h-10 items-center gap-1 rounded-2xl bg-[#06301C] px-3 text-[11px] font-bold text-white"
              >
                <Compass size={13} />
                GPS
              </button>
            )}
          </div>

          {searchResults.length > 0 && (
            <ul className="divide-y divide-[#E8EFEA] rounded-2xl border border-[#DCE8E0] bg-white text-xs shadow-sm dark:border-white/10 dark:bg-[#0B1B12]">
              {searchResults.map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectManualStart(place)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#F3FAF5] dark:hover:bg-white/5"
                  >
                    <p className="font-bold text-[#06301C] dark:text-white">
                      {place.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {place.address}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        {gpsError && !manualStart && (
          <p className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            {gpsError}
          </p>
        )}

        {/* Distance & ETA dark green card */}
        <div className="grid grid-cols-2 gap-4 rounded-2xl bg-[#06301C] p-4 text-white">
          <div>
            <p className="text-[10px] text-white/70">Distance</p>
            <p className="mt-0.5 text-xl font-extrabold">
              {displayDistanceKm === "—" ? "—" : `${displayDistanceKm} km`}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/70">Est. travel time</p>
            <p className="mt-0.5 text-xl font-extrabold">
              {displayEtaMins === "—" ? "—" : `${displayEtaMins} mins`}
            </p>
          </div>
        </div>

        {/* Voice Navigation Controls */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleToggleVoice}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-full text-xs font-bold transition ${
              voiceEnabled
                ? "bg-[#0FA958] text-white"
                : "bg-[#06301C] text-white hover:bg-[#0A4429]"
            }`}
          >
            <Volume2 size={14} />
            {voiceEnabled ? "Voice Active" : "Start Voice Navigation"}
          </button>

          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setVoiceEnabled(false);
            }}
            disabled={!voiceEnabled}
            className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#DCE8E0] bg-white text-xs font-bold text-[#06301C] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
          >
            <VolumeX size={14} />
            Stop / Mute Voice
          </button>
        </div>

        {routeError && (
          <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {routeError}
          </p>
        )}

        {/* Turn-by-Turn Steps */}
        <div className="rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-extrabold text-[#06301C] dark:text-white">
              Turn-by-turn steps
            </p>
            {loadingRoute && (
              <LoaderCircle size={13} className="animate-spin text-[#0FA958]" />
            )}
          </div>

          {!route || route.steps.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-white/60">
              {activeStart
                ? "Calculating turn-by-turn steps..."
                : "Enable GPS or search a starting point to see turn-by-turn directions."}
            </p>
          ) : (
            <ol className="max-h-52 space-y-2 overflow-y-auto pr-1 text-xs">
              {route.steps.map((step, idx) => {
                const isCurrent = idx === currentStepIndex;
                return (
                  <li
                    key={`${idx}-${step.instruction}`}
                    onClick={() => {
                      setCurrentStepIndex(idx);
                      if (voiceEnabled) speakStep(step);
                    }}
                    className={`cursor-pointer rounded-xl px-3 py-2 transition ${
                      isCurrent
                        ? "bg-[#06301C] font-bold text-white"
                        : "bg-white text-slate-600 hover:bg-[#E8F5E9] dark:bg-[#0B1B12] dark:text-white/80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        {idx + 1}. {step.instruction}
                      </span>
                      <span className="shrink-0 text-[10px] opacity-75">
                        {Math.round(step.distanceMeters)}m
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-bold text-white transition hover:bg-[#0A4429]"
        >
          <Share2 size={14} />
          Share Pin on WhatsApp
        </a>
      </section>

      {/* Right Card: Interactive React-Leaflet + MapTiler Map */}
      <section className="rounded-3xl border border-gray-100 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-[#10251a] lg:col-span-7">
        <LeafletRouteMap
          userPoint={activeStart}
          venuePoint={venuePoint}
          routeCoords={polylineCoords}
          heightClass="h-[520px]"
        />
      </section>
    </div>
  );
}
