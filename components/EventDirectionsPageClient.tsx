"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import {
  Compass,
  LoaderCircle,
  MapPin,
  Share2,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { MapPoint } from "@/components/LeafletRouteMap";

const LeafletRouteMap = dynamic(() => import("@/components/LeafletRouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[440px] items-center justify-center rounded-3xl border border-[#DCE8E0] bg-[#EEF5F0] text-sm font-medium text-slate-500">
      Loading interactive map...
    </div>
  ),
});

type EventDirectionsPageClientProps = {
  eventId: string;
  eventTitle: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
};

type RouteSummary = {
  distanceMeters: number;
  durationSeconds: number;
};

export default function EventDirectionsPageClient({
  eventId,
  eventTitle,
  location,
  latitude,
  longitude,
}: EventDirectionsPageClientProps) {
  const venueLat = latitude ?? 6.4281;
  const venueLng = longitude ?? 3.4219;
  const venuePoint: MapPoint = {
    lat: venueLat,
    lng: venueLng,
    label: location || eventTitle,
  };

  const [originText, setOriginText] = useState("");
  const [userPoint, setUserPoint] = useState<MapPoint | null>(null);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [directions, setDirections] = useState("");
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  async function fetchRouteAndAI(
    customOriginText?: string,
    customPoint?: MapPoint | null,
  ) {
    setLoading(true);
    setError("");
    const activePoint = customPoint ?? userPoint;

    try {
      const [aiRes, navRes] = await Promise.all([
        axios.post<{
          directions: string;
          routeSummary: RouteSummary | null;
        }>("/api/ai/directions", {
          eventId,
          originText: customOriginText ?? originText,
          originLatitude: activePoint?.lat,
          originLongitude: activePoint?.lng,
        }),
        activePoint
          ? axios
              .get<{
                route?: {
                  coordinates: Array<[number, number]>;
                  distanceMeters: number;
                  durationSeconds: number;
                };
              }>("/api/navigation", {
                params: {
                  originLatitude: activePoint.lat,
                  originLongitude: activePoint.lng,
                  destinationLatitude: venueLat,
                  destinationLongitude: venueLng,
                },
              })
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      setDirections(aiRes.data.directions);
      if (navRes?.data?.route) {
        const flipped: Array<[number, number]> = navRes.data.route.coordinates.map(
          ([lng, lat]) => [lat, lng],
        );
        setRouteCoords(flipped);
        setRouteSummary({
          distanceMeters: navRes.data.route.distanceMeters,
          durationSeconds: navRes.data.route.durationSeconds,
        });
      } else if (aiRes.data.routeSummary) {
        setRouteSummary(aiRes.data.routeSummary);
      }
    } catch (err) {
      if (axios.isAxiosError<{ error?: string }>(err)) {
        setError(err.response?.data?.error || "Could not generate directions.");
      } else {
        setError("Could not generate directions.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const point: MapPoint = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: "Your current GPS location",
          };
          setUserPoint(point);
        },
        () => {
          // User can click Use GPS manually.
        },
        { enableHighAccuracy: true, timeout: 8000 },
      );
    }
  }, []);

  function handleUseGPS() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in your browser.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point: MapPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: "Your current GPS location",
        };
        setUserPoint(point);
        setLocating(false);
        void fetchRouteAndAI(originText, point);
      },
      () => {
        setLocating(false);
        setError("Unable to read GPS location. Enter your starting landmark.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void fetchRouteAndAI();
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Directions to ${eventTitle} (${location}): https://www.google.com/maps/dir/?api=1&destination=${venueLat},${venueLng}`,
  )}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Card: Plan your route */}
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-5">
        <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
          Plan your route
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500">
              Your starting point
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-[#DCE8E0] bg-[#F7FAF8] px-3 dark:border-white/10 dark:bg-white/5">
              <MapPin size={15} className="shrink-0 text-[#0FA958]" />
              <input
                type="text"
                value={originText}
                onChange={(e) => setOriginText(e.target.value)}
                placeholder="e.g. OAU Main Gate, Lekki Phase 1..."
                className="h-11 min-w-0 flex-1 bg-transparent text-xs text-[#06301C] outline-none dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500">
              Event venue
            </label>
            <div className="flex h-11 items-center rounded-2xl border border-[#DCE8E0] bg-[#F7FAF8] px-3 text-xs font-semibold text-[#06301C] dark:border-white/10 dark:bg-white/5 dark:text-white">
              <span className="truncate">{location || eventTitle}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleUseGPS}
              disabled={locating || loading}
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#DCE8E0] bg-white text-xs font-bold text-[#06301C] transition hover:bg-[#E8F5E9] disabled:opacity-60"
            >
              {locating ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <Compass size={14} className="text-[#0FA958]" />
              )}
              {userPoint ? "Refresh GPS" : "Use My GPS"}
            </button>

            <button
              type="submit"
              disabled={loading}
              className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#06301C] text-xs font-bold text-white transition hover:bg-[#0A4429] disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}
              AI Directions
            </button>
          </div>
        </form>

        {/* Distance & Time dark green card */}
        <div className="mt-4 grid grid-cols-2 gap-4 rounded-2xl bg-[#06301C] p-4 text-white">
          <div>
            <p className="text-[10px] text-white/70">Distance</p>
            <p className="mt-0.5 text-xl font-extrabold">
              {routeSummary
                ? `${(routeSummary.distanceMeters / 1000).toFixed(1)} km`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/70">Est. travel time</p>
            <p className="mt-0.5 text-xl font-extrabold">
              {routeSummary
                ? `${Math.max(1, Math.round(routeSummary.durationSeconds / 60))} mins`
                : "—"}
            </p>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {error}
          </p>
        )}

        {directions && (
          <div className="mt-4 rounded-2xl bg-[#F3FAF5] p-4 text-xs leading-6 text-slate-700 dark:bg-white/5 dark:text-white/80">
            <p className="mb-1.5 font-extrabold text-[#06301C] dark:text-white">
              AI Route &amp; Arrival Steps
            </p>
            <div className="whitespace-pre-line">{directions}</div>
          </div>
        )}

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-bold text-white transition hover:bg-[#0A4429]"
        >
          <Share2 size={14} />
          Share Pin on WhatsApp
        </a>
      </section>

      {/* Right Card: Interactive React-Leaflet Map */}
      <section className="rounded-3xl border border-gray-100 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-[#10251a] lg:col-span-7">
        <LeafletRouteMap
          userPoint={userPoint}
          venuePoint={venuePoint}
          routeCoords={routeCoords}
          heightClass="h-[460px]"
        />
      </section>
    </div>
  );
}
