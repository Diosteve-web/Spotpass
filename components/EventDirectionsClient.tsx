"use client";

import axios from "axios";
import { Compass, LoaderCircle, MapPin, Navigation, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";

type EventDirectionsClientProps = {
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

export default function EventDirectionsClient({
  eventId,
  eventTitle,
  location,
  latitude,
  longitude,
}: EventDirectionsClientProps) {
  const [originText, setOriginText] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [directions, setDirections] = useState("");
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  async function requestDirections(
    customOrigin?: string,
    customCoords?: { lat: number; lng: number } | null,
  ) {
    setLoading(true);
    setError("");

    try {
      const { data } = await axios.post<{
        directions: string;
        routeSummary: RouteSummary | null;
      }>("/api/ai/directions", {
        eventId,
        originText: customOrigin ?? originText,
        originLatitude: (customCoords ?? coords)?.lat,
        originLongitude: (customCoords ?? coords)?.lng,
      });

      setDirections(data.directions);
      setRouteSummary(data.routeSummary);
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void requestDirections();
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }

    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setCoords(nextCoords);
        setLocating(false);
        void requestDirections(originText, nextCoords);
      },
      () => {
        setLocating(false);
        setError("Could not access your GPS location. Type a landmark instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const mapsHref =
    latitude !== null && longitude !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location || eventTitle)}`;

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-[#E6EFE9] bg-white p-5 shadow-[0_10px_30px_rgba(6,48,28,0.06)] dark:border-white/10 dark:bg-[#10251a] sm:p-6"
      >
        <label
          htmlFor="origin"
          className="block text-xs font-bold uppercase tracking-[0.16em] text-[#0FA958]"
        >
          Your starting point
        </label>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <div className="flex h-12 flex-1 items-center gap-2 rounded-full border border-[#DCE8E0] bg-[#F7FAF8] px-4 focus-within:border-[#0FA958] dark:border-white/10 dark:bg-white/5">
            <MapPin size={16} className="shrink-0 text-[#0FA958]" />
            <input
              id="origin"
              type="text"
              value={originText}
              onChange={(e) => setOriginText(e.target.value)}
              placeholder="e.g. OAU Main Gate, Lekki Phase 1, Wuse II..."
              className="min-w-0 flex-1 bg-transparent text-sm text-[#06301C] outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-white/40"
            />
          </div>

          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating || loading}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-5 text-xs font-bold text-[#06301C] transition hover:bg-[#EEF5F0] disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-white"
          >
            {locating ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Compass size={15} className="text-[#0FA958]" />
            )}
            Use GPS
          </button>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#06301C] px-6 text-sm font-bold text-white transition hover:bg-[#0A4429] disabled:opacity-60"
          >
            {loading ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Sparkles size={16} />
            )}
            Write AI Directions
          </button>
        </div>

        {coords && (
          <p className="mt-2 text-xs text-[#0FA958]">
            GPS locked ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)})
          </p>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-3xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-700 dark:border-red-400/20 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {directions && (
        <section className="rounded-3xl border border-[#E6EFE9] bg-white p-6 shadow-[0_10px_30px_rgba(6,48,28,0.06)] dark:border-white/10 dark:bg-[#10251a]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EFEA] pb-4 dark:border-white/10">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F5E9] text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]">
                <Navigation size={16} />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-[#06301C] dark:text-white">
                  AI Route Guide
                </h2>
                <p className="text-xs text-slate-500 dark:text-white/60">
                  Tailored directions to {location || eventTitle}
                </p>
              </div>
            </div>

            {routeSummary && (
              <span className="rounded-full bg-[#E8F5E9] px-3.5 py-1.5 text-xs font-bold text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]">
                {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{" "}
                {Math.max(1, Math.round(routeSummary.durationSeconds / 60))} min walk
              </span>
            )}
          </div>

          <div className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-white/80">
            {directions}
          </div>

          <div className="mt-5 border-t border-[#E8EFEA] pt-4 dark:border-white/10">
            <a
              href={mapsHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-[#F7FAF8] px-4 py-2 text-xs font-bold text-[#06301C] transition hover:bg-[#E8F5E9] dark:border-white/15 dark:bg-white/5 dark:text-white"
            >
              Open in Google Maps
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
