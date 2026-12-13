"use client";

import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Search,
  UploadCloud,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import Navbar from "@/components/Navbar";

type PlaceSuggestion = {
  placeId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  selectionToken: string;
};

type UploadedImage = {
  url: string;
  publicId: string;
};

type UploadSignature = {
  cloudName: string;
  apiKey: string;
  folder: string;
  publicId: string;
  timestamp: number;
  signature: string;
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function CreateEventPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localPreviewRef = useRef<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [coverImage, setCoverImage] = useState<UploadedImage | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const query = locationQuery.trim();
    if (selectedPlace?.name === query || query.length < 2) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError("");
      try {
        const response = await axios.get<{ places: PlaceSuggestion[] }>(
          `/api/venues/search-places?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        setSuggestions(response.data.places);
        setActiveSuggestion(-1);
      } catch (error) {
        if (!axios.isCancel(error)) {
          setSuggestions([]);
          setSearchError(getErrorMessage(error, "Location search is temporarily unavailable."));
        }
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    }, 500);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [locationQuery, selectedPlace]);

  useEffect(() => {
    return () => {
      if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
    };
  }, []);

  const selectPlace = (place: PlaceSuggestion) => {
    setSelectedPlace(place);
    setLocationQuery(place.name);
    setSuggestions([]);
    setIsSearching(false);
    setSearchError("");
    setActiveSuggestion(-1);
  };

  const onLocationKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setSuggestions([]);
      setActiveSuggestion(-1);
      return;
    }
    if (!suggestions.length) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestion((current) =>
        current <= 0 ? suggestions.length - 1 : current - 1,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectPlace(suggestions[activeSuggestion] || suggestions[0]);
    }
  };

  const uploadPoster = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFormError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setFormError("The poster must be 5 MB or smaller.");
      return;
    }

    setFormError("");
    if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
    const localPreview = URL.createObjectURL(file);
    localPreviewRef.current = localPreview;
    setCoverPreview(localPreview);
    setCoverImage(null);
    setUploadProgress(0);
    setIsUploading(true);

    try {
      const { data: signature } = await axios.post<UploadSignature>(
        "/api/cloudinary/signature",
        { type: "event" },
      );
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", signature.apiKey);
      formData.append("timestamp", String(signature.timestamp));
      formData.append("folder", signature.folder);
      formData.append("public_id", signature.publicId);
      formData.append("signature", signature.signature);

      const { data } = await axios.post<{ secure_url: string; public_id: string }>(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`,
        formData,
        {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              setUploadProgress(
                Math.round((progressEvent.loaded / progressEvent.total) * 100),
              );
            }
          },
        },
      );
      if (!data.secure_url || !data.public_id) {
        throw new Error("Cloudinary did not return the uploaded image.");
      }

      setCoverImage({ url: data.secure_url, publicId: data.public_id });
      setCoverPreview(data.secure_url);
      if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
      localPreviewRef.current = null;
      setUploadProgress(100);
    } catch (error) {
      setFormError(getErrorMessage(error, "Could not upload the event poster."));
    } finally {
      setIsUploading(false);
    }
  };

  const submitEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!selectedPlace) {
      setFormError("Choose a location from the search results.");
      return;
    }
    if (isUploading) {
      setFormError("Wait for the poster upload to finish.");
      return;
    }

    setIsSubmitting(true);
    try {
      await axios.post<{ event: { id: string } }>("/api/events", {
        title,
        description,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
        place: selectedPlace,
        coverImage,
      });
      router.push("/events");
    } catch (error) {
      setFormError(getErrorMessage(error, "Could not create the event."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const mapBounds = selectedPlace
    ? [
        selectedPlace.longitude - 0.006,
        selectedPlace.latitude - 0.004,
        selectedPlace.longitude + 0.006,
        selectedPlace.latitude + 0.004,
      ]
        .map((coordinate) => coordinate.toFixed(6))
        .join(",")
    : "";
  const mapUrl = selectedPlace
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${mapBounds}&layer=mapnik&marker=${selectedPlace.latitude},${selectedPlace.longitude}`
    : "";

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#F6F8F6] px-4 py-8 text-[#153322] dark:bg-[#07140d] dark:text-[#edf8f0] sm:px-6 lg:py-12">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/events"
            className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-[#0b6336] dark:text-white/60 dark:hover:text-white"
          >
            <ArrowLeft size={16} />
            Back to events
          </Link>

          <div className="mb-8 flex flex-col justify-between gap-5 border-b border-[#e1e9e3] pb-7 dark:border-white/10 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#18864a]">
                Event studio
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Create an event
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-white/60">
                Add the details, choose a verified venue, and publish your event on Spotpass.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-white/55">
              <span className="h-2 w-2 rounded-full bg-[#1a9b57]" />
              Changes are saved when you publish
            </span>
          </div>

          <form onSubmit={submitEvent} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-8">
              <section className="border-b border-[#e1e9e3] pb-8 dark:border-white/10">
                <div className="mb-5">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#18864a]">
                    01 · Event details
                  </p>
                  <h2 className="mt-1 text-xl font-bold">Tell people what it is</h2>
                </div>
                <div className="space-y-5">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold">Event name</span>
                    <input
                      required
                      minLength={3}
                      maxLength={120}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="e.g. Campus Founders Meetup"
                      className="h-12 w-full rounded-xl border border-[#dbe5dd] bg-white px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#29975a] focus:ring-4 focus:ring-[#29975a]/10 dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-white/30"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold">Description</span>
                    <textarea
                      rows={5}
                      maxLength={2000}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="What should guests know before they arrive?"
                      className="w-full resize-y rounded-xl border border-[#dbe5dd] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#29975a] focus:ring-4 focus:ring-[#29975a]/10 dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-white/30"
                    />
                    <span className="mt-1 block text-right text-xs text-slate-400">
                      {description.length}/2,000
                    </span>
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold">Starts</span>
                      <span className="relative block">
                        <CalendarDays
                          size={16}
                          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          required
                          type="datetime-local"
                          value={startsAt}
                          onChange={(event) => setStartsAt(event.target.value)}
                          className="h-12 w-full rounded-xl border border-[#dbe5dd] bg-white pl-11 pr-3 text-sm outline-none focus:border-[#29975a] focus:ring-4 focus:ring-[#29975a]/10 dark:border-white/10 dark:bg-white/[0.04]"
                        />
                      </span>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold">Ends <span className="font-normal text-slate-400">(optional)</span></span>
                      <span className="relative block">
                        <CalendarDays
                          size={16}
                          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="datetime-local"
                          value={endsAt}
                          onChange={(event) => setEndsAt(event.target.value)}
                          className="h-12 w-full rounded-xl border border-[#dbe5dd] bg-white pl-11 pr-3 text-sm outline-none focus:border-[#29975a] focus:ring-4 focus:ring-[#29975a]/10 dark:border-white/10 dark:bg-white/[0.04]"
                        />
                      </span>
                    </label>
                  </div>
                </div>
              </section>

              <section className="border-b border-[#e1e9e3] pb-8 dark:border-white/10">
                <div className="mb-5">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#18864a]">
                    02 · Location
                  </p>
                  <h2 className="mt-1 text-xl font-bold">Where will it happen?</h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-white/55">
                    Search and select a place. Its coordinates are verified and stored automatically.
                  </p>
                </div>

                <div className="relative">
                  <label htmlFor="event-location" className="mb-2 block text-sm font-semibold">
                    Venue or address
                  </label>
                  <div className="relative">
                    <Search
                      size={17}
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="event-location"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={suggestions.length > 0}
                      aria-controls="location-suggestions"
                      aria-activedescendant={
                        activeSuggestion >= 0 ? `location-option-${activeSuggestion}` : undefined
                      }
                      autoComplete="off"
                      value={locationQuery}
                      onChange={(event) => {
                        setLocationQuery(event.target.value);
                        setSelectedPlace(null);
                        setSuggestions([]);
                        setIsSearching(false);
                        setSearchError("");
                      }}
                      onKeyDown={onLocationKeyDown}
                      placeholder="Search a venue, street, or landmark"
                      className="h-12 w-full rounded-xl border border-[#dbe5dd] bg-white pl-11 pr-12 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#29975a] focus:ring-4 focus:ring-[#29975a]/10 dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-white/30"
                    />
                    {isSearching ? (
                      <LoaderCircle
                        size={17}
                        className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-[#18864a]"
                      />
                    ) : (
                      <MapPin
                        size={17}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    )}
                  </div>
                  {suggestions.length > 0 && (
                    <ul
                      id="location-suggestions"
                      role="listbox"
                      aria-label="Location search results"
                      className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-[#dbe5dd] bg-white p-1 shadow-xl dark:border-white/10 dark:bg-[#102219]"
                    >
                      {suggestions.map((place, index) => (
                        <li
                          key={place.placeId}
                        >
                          <button
                            type="button"
                            id={`location-option-${index}`}
                            role="option"
                            aria-selected={index === activeSuggestion}
                            tabIndex={-1}
                            onClick={() => selectPlace(place)}
                            onMouseEnter={() => setActiveSuggestion(index)}
                            className={`flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition ${
                              index === activeSuggestion
                                ? "bg-[#edf7f0] dark:bg-white/10"
                                : "hover:bg-[#f5f8f5] dark:hover:bg-white/5"
                            }`}
                          >
                            <MapPin size={16} className="mt-0.5 shrink-0 text-[#18864a]" />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{place.name}</span>
                              <span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-white/55">
                                {place.address}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {searchError && (
                    <p role="status" className="mt-2 text-sm text-red-600 dark:text-red-400">
                      {searchError}
                    </p>
                  )}
                  {!searchError && locationQuery.trim().length > 0 && locationQuery.trim().length < 2 && (
                    <p className="mt-2 text-xs text-slate-400">Type at least 2 characters to search.</p>
                  )}
                </div>

                {selectedPlace && (
                  <div className="mt-4 overflow-hidden rounded-xl border border-[#dbe5dd] bg-white dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="flex items-start gap-3 p-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e8f5eb] text-[#168248] dark:bg-[#17472d] dark:text-[#bdeacb]">
                        <Check size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{selectedPlace.name}</p>
                        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-white/55">
                          {selectedPlace.address}
                        </p>
                        <p className="mt-2 text-[11px] font-semibold text-[#168248] dark:text-[#8bd5a6]">
                          Verified place selected
                        </p>
                      </div>
                    </div>
                    <iframe
                      title={`Map showing ${selectedPlace.name}`}
                      src={mapUrl}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-48 w-full border-t border-[#e6ede7] dark:border-white/10"
                    />
                  </div>
                )}
              </section>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-300"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <Link
                  href="/events"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-[#dbe5dd] px-6 text-sm font-bold text-slate-600 transition hover:bg-white dark:border-white/10 dark:text-white/70 dark:hover:bg-white/5"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting || isUploading}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0b6336] px-7 text-sm font-bold text-white transition hover:bg-[#084c29] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? <LoaderCircle size={17} className="animate-spin" /> : null}
                  {isSubmitting ? "Publishing…" : "Publish event"}
                </button>
              </div>
            </div>

            <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
              <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="mb-4">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#18864a]">
                    Cover image
                  </p>
                  <h2 className="mt-1 text-lg font-bold">Make it recognizable</h2>
                </div>
                <div className="overflow-hidden rounded-xl border border-dashed border-[#cbd9ce] bg-[#f7faf7] dark:border-white/15 dark:bg-white/[0.03]">
                  {coverPreview ? (
                    <div className="relative aspect-[4/3]">
                      <Image
                        src={coverPreview}
                        alt="Event poster preview"
                        fill
                        unoptimized
                        className="object-cover"
                        sizes="(max-width: 1024px) 100vw, 340px"
                      />
                      {isUploading && (
                        <div className="absolute inset-x-0 bottom-0 bg-black/65 px-3 py-2 text-xs font-semibold text-white">
                          Uploading poster · {uploadProgress}%
                          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/25">
                            <div
                              className="h-full rounded-full bg-[#70d990] transition-[width]"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex aspect-[4/3] w-full flex-col items-center justify-center px-5 text-center transition hover:bg-[#eff7f0] dark:hover:bg-white/5"
                    >
                      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e8f5eb] text-[#168248] dark:bg-[#17472d] dark:text-[#bdeacb]">
                        <ImagePlus size={21} />
                      </span>
                      <span className="text-sm font-bold">Upload a poster</span>
                      <span className="mt-1 text-xs text-slate-500 dark:text-white/50">
                        JPG, PNG, or WebP · up to 5 MB
                      </span>
                    </button>
                  )}
                </div>
                {coverPreview && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#dbe5dd] text-xs font-bold text-slate-600 transition hover:bg-[#f7faf7] disabled:opacity-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/5"
                  >
                    {isUploading ? (
                      <LoaderCircle size={14} className="animate-spin" />
                    ) : (
                      <UploadCloud size={14} />
                    )}
                    {isUploading ? "Uploading…" : coverImage ? "Replace poster" : "Choose another image"}
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={uploadPoster}
                  className="hidden"
                />
              </section>

              <section className="rounded-2xl bg-[#eaf4ec] p-5 dark:bg-[#10291b]">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <MapPin size={16} className="text-[#168248]" />
                  Location is confirmed
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-white/60">
                  Select a search result to attach its verified place ID and coordinates. You won’t need to enter coordinates yourself.
                </p>
              </section>
            </aside>
          </form>
        </div>
      </main>
    </>
  );
}
