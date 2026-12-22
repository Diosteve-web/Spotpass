"use client";

import { useEffect, useState } from "react";

export type UserLocationState = {
  location: { lat: number; lng: number } | null;
  accuracy: number | null;
  error: string | null;
  loading: boolean;
  permissionState: "prompt" | "granted" | "denied" | "unsupported";
};

export function useUserLocation(): UserLocationState {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionState, setPermissionState] = useState<
    "prompt" | "granted" | "denied" | "unsupported"
  >("prompt");

  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      const timer = window.setTimeout(() => {
        setPermissionState("unsupported");
        setError("Geolocation is not supported by this browser. Enter a start point manually.");
        setLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (cancelled) return;
          setPermissionState(status.state);
          status.onchange = () => {
            if (!cancelled) setPermissionState(status.state);
          };
        })
        .catch(() => {
          // Ignore browsers that block permissions query
        });
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (cancelled) return;
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setAccuracy(Math.round(position.coords.accuracy));
        setPermissionState("granted");
        setError(null);
        setLoading(false);
      },
      (geoError) => {
        if (cancelled) return;
        setLoading(false);
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setPermissionState("denied");
          setError("Location permission denied. Search and select a starting point manually.");
        } else if (geoError.code === geoError.TIMEOUT) {
          setError("GPS timed out. Move to an open area or enter a starting point.");
        } else {
          setError("GPS signal unavailable. Enter your starting point manually.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 10000,
      },
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  return { location, accuracy, error, loading, permissionState };
}
