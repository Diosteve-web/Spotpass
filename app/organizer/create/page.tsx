"use client";

import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleDollarSign,
  Eye,
  EyeOff,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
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

type TicketDraft = {
  id: string;
  name: string;
  price: string;
  quantity: string;
  description: string;
  perks: string[];
};

const TICKET_PERKS = ["Priority Entry", "VIP Lounge", "Free Drink", "Merch Pack"];
const EVENT_THEMES = [
  { id: "crimson", label: "Crimson", color: "#e74358" },
  { id: "amber", label: "Amber", color: "#f0a51b" },
  { id: "emerald", label: "Emerald", color: "#12a56a" },
  { id: "violet", label: "Violet", color: "#9865e8" },
];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function CreateEventPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localPreviewRef = useRef<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [locationType, setLocationType] = useState<"IN_PERSON" | "VIRTUAL">("IN_PERSON");
  const [virtualUrl, setVirtualUrl] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [aiMatch, setAiMatch] = useState<PlaceSuggestion | null>(null);
  const [aiMatchError, setAiMatchError] = useState("");
  const [isAiMatching, setIsAiMatching] = useState(false);
  const [coverImage, setCoverImage] = useState<UploadedImage | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [theme, setTheme] = useState("emerald");
  const [isPublic, setIsPublic] = useState(true);
  const [ticketMode, setTicketMode] = useState<"FREE" | "PAID" | "MIXED">("MIXED");
  const [serviceFeePayer, setServiceFeePayer] = useState<"BUYER" | "ORGANIZER">("BUYER");
  const [tickets, setTickets] = useState<TicketDraft[]>([
    {
      id: "general-admission",
      name: "General Admission",
      price: "0",
      quantity: "250",
      description: "General admission",
      perks: [],
    },
  ]);
  const [ticketDraft, setTicketDraft] = useState<TicketDraft>({
    id: "",
    name: "",
    price: "0",
    quantity: "100",
    description: "",
    perks: [],
  });
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [publishedEvent, setPublishedEvent] = useState("");

  useEffect(() => {
    const query = locationQuery.trim();
    if (locationType !== "IN_PERSON" || selectedPlace?.name === query || query.length < 2) return;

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
  }, [locationQuery, locationType, selectedPlace]);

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
    setAiMatch(null);
    setAiMatchError("");
    setActiveSuggestion(-1);
  };

  const findAiPlaceMatch = async () => {
    const query = locationQuery.trim();
    if (query.length < 2) return;

    setIsAiMatching(true);
    setAiMatch(null);
    setAiMatchError("");
    try {
      const { data } = await axios.post<{ place: PlaceSuggestion | null }>(
        "/api/venues/confirm-place",
        { query },
      );
      if (!data.place) {
        setAiMatchError("AI could not find a clear match. Choose one of the Geoapify results.");
        return;
      }
      setAiMatch(data.place);
    } catch (error) {
      setAiMatchError(getErrorMessage(error, "AI location matching is temporarily unavailable."));
    } finally {
      setIsAiMatching(false);
    }
  };

  const setTicketModeAndPrices = (mode: "FREE" | "PAID" | "MIXED") => {
    setTicketMode(mode);
    if (mode === "FREE") {
      setTickets((current) => current.map((ticket) => ({ ...ticket, price: "0" })));
      setTicketDraft((current) => ({ ...current, price: "0" }));
    } else if (mode === "PAID") {
      setTickets((current) =>
        current.map((ticket) =>
          Number(ticket.price) > 0 ? ticket : { ...ticket, price: "500" },
        ),
      );
      setTicketDraft((current) =>
        Number(current.price) > 0 ? current : { ...current, price: "500" },
      );
    }
  };

  const saveTicketDraft = () => {
    const price = Number(ticketDraft.price);
    const quantity = Number(ticketDraft.quantity);
    if (!ticketDraft.name.trim() || !Number.isFinite(price) || !Number.isInteger(quantity)) {
      setFormError("Add a ticket name, a valid price, and a whole-number quantity.");
      return;
    }
    if (
      price < 0 ||
      price > 99_999_999.99 ||
      quantity < 1 ||
      quantity > 100_000 ||
      (ticketMode === "FREE" && price !== 0) ||
      (ticketMode === "PAID" && price <= 0)
    ) {
      setFormError("Check the ticket price and quantity for the selected ticket mode.");
      return;
    }

    setTickets((current) => {
      const nextTicket = {
        ...ticketDraft,
        name: ticketDraft.name.trim(),
        description: ticketDraft.description.trim(),
        perks: [...ticketDraft.perks],
      };
      return editingTicketId
        ? current.map((ticket) => (ticket.id === editingTicketId ? nextTicket : ticket))
        : [...current, { ...nextTicket, id: crypto.randomUUID() }];
    });
    setTicketDraft({
      id: "",
      name: "",
      price: ticketMode === "PAID" ? "500" : "0",
      quantity: "100",
      description: "",
      perks: [],
    });
    setEditingTicketId(null);
    setFormError("");
  };

  const editTicket = (ticket: TicketDraft) => {
    setTicketDraft({ ...ticket });
    setEditingTicketId(ticket.id);
  };

  const removeTicket = (id: string) => {
    setTickets((current) => current.filter((ticket) => ticket.id !== id));
    if (editingTicketId === id) {
      setEditingTicketId(null);
      setTicketDraft({
        id: "",
        name: "",
        price: ticketMode === "PAID" ? "500" : "0",
        quantity: "100",
        description: "",
        perks: [],
      });
    }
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
    if (locationType === "IN_PERSON" && !selectedPlace) {
      setFormError("Choose a location from the search results.");
      return;
    }
    if (!tickets.length) {
      setFormError("Add at least one ticket tier before publishing.");
      return;
    }
    if (locationType === "VIRTUAL" && virtualUrl.trim()) {
      try {
        const url = new URL(virtualUrl.trim());
        if (url.protocol !== "https:") throw new Error("Virtual event links must use HTTPS.");
      } catch {
        setFormError("Enter a valid HTTPS link for your virtual event.");
        return;
      }
    }
    if (isUploading) {
      setFormError("Wait for the poster upload to finish.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data } = await axios.post<{ event: { id: string; title: string } }>("/api/events", {
        title,
        description,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
        locationType,
        virtualUrl: locationType === "VIRTUAL" ? virtualUrl.trim() : null,
        place: locationType === "IN_PERSON" ? selectedPlace : null,
        coverImage,
        theme,
        isPublic,
        ticketMode,
        serviceFeePayer,
        tickets: tickets.map(({ name, price, quantity, description, perks }) => ({
          name,
          price: Number(price),
          quantity: Number(quantity),
          description,
          perks,
        })),
      });
      setPublishedEvent(data.event.title);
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
            href="/explore"
            className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-[#0b6336] dark:text-white/60 dark:hover:text-white"
          >
            <ArrowLeft size={16} />
            Back to events
          </Link>

          <div className="mb-6 flex flex-col justify-between gap-5 border-b border-[#e1e9e3] pb-6 dark:border-white/10 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#18864a]">
                Organizer studio
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Create Event Studio
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-white/60">
                Set your event theme, pin the venue, and build free, paid, or mixed tickets.
              </p>
            </div>
            <button
              type="submit"
              form="create-event-form"
              disabled={isSubmitting || isUploading || Boolean(publishedEvent)}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#06301c] px-6 text-sm font-bold text-white transition hover:bg-[#0b6336] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}
              {isSubmitting ? "Publishing…" : publishedEvent ? "Event published" : "Publish event"}
            </button>
          </div>

          <form
            id="create-event-form"
            onSubmit={submitEvent}
            className="grid items-start gap-6 md:grid-cols-[minmax(250px,0.86fr)_minmax(400px,1.14fr)]"
          >
            <div className="space-y-5">
              <section className="rounded-2xl border border-[#e1e9e3] bg-white p-4 dark:border-white/10 dark:bg-white/[0.04] sm:p-5">
                <div className="relative overflow-hidden rounded-xl border border-dashed border-[#cbd9ce] bg-[#f7faf7] dark:border-white/15 dark:bg-white/[0.03]">
                  {coverPreview ? (
                    <div className="relative aspect-[16/9]">
                      <Image
                        src={coverPreview}
                        alt="Event poster preview"
                        fill
                        unoptimized
                        className="object-cover"
                        sizes="(max-width: 1024px) 100vw, 440px"
                      />
                      {isUploading && (
                        <div className="absolute inset-x-0 bottom-0 bg-black/70 px-3 py-2 text-xs font-semibold text-white">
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
                    <div className="flex aspect-[16/9] flex-col items-center justify-center px-5 text-center">
                      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#e8f5eb] text-[#168248] dark:bg-[#17472d] dark:text-[#bdeacb]">
                        <ImagePlus size={20} />
                      </span>
                      <span className="text-sm font-bold">Add an event cover</span>
                      <span className="mt-1 text-xs text-slate-500 dark:text-white/50">
                        JPG, PNG, or WebP · up to 5 MB
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="absolute bottom-3 right-3 inline-flex h-9 items-center gap-2 rounded-lg bg-white/95 px-3 text-xs font-bold text-[#153322] shadow-sm transition hover:bg-white disabled:opacity-50 dark:bg-[#102219]/95 dark:text-white"
                  >
                    {isUploading ? (
                      <LoaderCircle size={14} className="animate-spin" />
                    ) : (
                      <UploadCloud size={14} />
                    )}
                    {coverImage ? "Replace cover" : "Upload cover"}
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={uploadPoster}
                  className="hidden"
                />
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold">Choose theme</p>
                  <div className="flex flex-wrap gap-2">
                    {EVENT_THEMES.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setTheme(option.id)}
                        aria-pressed={theme === option.id}
                        className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition ${
                          theme === option.id
                            ? "border-[#168248] bg-[#f1f8f2] text-[#153322] dark:bg-[#17472d] dark:text-white"
                            : "border-[#e1e9e3] bg-white text-slate-600 dark:border-white/10 dark:bg-transparent dark:text-white/70"
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: option.color }}
                        />
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#edf1ed] pt-4 dark:border-white/10">
                  <span className="text-xs font-bold">Visibility</span>
                  <div className="inline-flex rounded-full bg-[#f0f5f1] p-1 dark:bg-white/5">
                    <button
                      type="button"
                      onClick={() => setIsPublic(true)}
                      aria-pressed={isPublic}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
                        isPublic
                          ? "bg-[#06301c] text-white"
                          : "text-slate-500 dark:text-white/55"
                      }`}
                    >
                      <Eye size={12} /> Public
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublic(false)}
                      aria-pressed={!isPublic}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
                        !isPublic
                          ? "bg-[#06301c] text-white"
                          : "text-slate-500 dark:text-white/55"
                      }`}
                    >
                      <EyeOff size={12} /> Private
                    </button>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="mb-5">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#18864a]">
                    Event details & venue
                  </p>
                </div>
                <div className="mb-5">
                  <h2 className="text-lg font-bold">Tell people what it is</h2>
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

              <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="mb-5">
                  <h2 className="text-lg font-bold">Venue</h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-white/55">
                    Choose where guests will join. Venue coordinates are never editable.
                  </p>
                </div>

                <div className="mb-4 inline-flex rounded-full bg-[#f0f5f1] p-1 dark:bg-white/5">
                  {(["IN_PERSON", "VIRTUAL"] as const).map((format) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() => {
                        setLocationType(format);
                        setSelectedPlace(null);
                        setLocationQuery("");
                        setSuggestions([]);
                        setSearchError("");
                        setAiMatch(null);
                        setAiMatchError("");
                      }}
                      aria-pressed={locationType === format}
                      className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                        locationType === format
                          ? "bg-[#06301c] text-white"
                          : "text-slate-500 dark:text-white/55"
                      }`}
                    >
                      {format === "IN_PERSON" ? "In-person" : "Virtual"}
                    </button>
                  ))}
                </div>

                {locationType === "VIRTUAL" ? (
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold">Virtual event link <span className="font-normal text-slate-400">(optional)</span></span>
                    <input
                      type="url"
                      value={virtualUrl}
                      onChange={(event) => setVirtualUrl(event.target.value)}
                      placeholder="https://meeting.example.com/..."
                      className="h-11 w-full rounded-xl border border-[#dbe5dd] bg-white px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#29975a] focus:ring-4 focus:ring-[#29975a]/10 dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-white/30"
                    />
                  </label>
                ) : (
                <>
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
                        setAiMatch(null);
                        setAiMatchError("");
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
                  {locationQuery.trim().length >= 2 && !selectedPlace && (
                    <button
                      type="button"
                      onClick={findAiPlaceMatch}
                      disabled={isAiMatching}
                      className="mt-3 inline-flex h-9 items-center gap-2 rounded-full border border-[#cfe4d4] px-3 text-xs font-bold text-[#17643a] transition hover:bg-[#edf8f0] disabled:cursor-wait disabled:opacity-60 dark:border-white/10 dark:text-[#bdeacb] dark:hover:bg-white/5"
                    >
                      {isAiMatching ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        <Sparkles size={14} />
                      )}
                      {isAiMatching ? "Finding a match…" : "Find best match with AI"}
                    </button>
                  )}
                  {aiMatchError && (
                    <p role="status" className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                      {aiMatchError}
                    </p>
                  )}
                </div>

                {aiMatch && (
                  <div className="mt-4 rounded-xl border border-[#cfe4d4] bg-[#f3faf5] p-4 dark:border-[#286743] dark:bg-[#17472d]/30">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#17643a] dark:text-[#bdeacb]">
                      AI suggestion · verify before confirming
                    </p>
                    <p className="mt-2 text-sm font-bold">{aiMatch.name}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-white/60">
                      {aiMatch.address}
                    </p>
                    <p className="mt-2 text-[11px] text-slate-500 dark:text-white/50">
                      Coordinates and place details are unchanged from Geoapify.
                    </p>
                    <button
                      type="button"
                      onClick={() => selectPlace(aiMatch)}
                      className="mt-3 h-9 rounded-full bg-[#06301c] px-4 text-xs font-bold text-white transition hover:bg-[#0b6336]"
                    >
                      Confirm this location
                    </button>
                  </div>
                )}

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
                </>
                )}
              </section>

              {publishedEvent && (
                <p
                  role="status"
                  className="rounded-xl border border-[#cce7d3] bg-[#edf8f0] px-4 py-3 text-sm font-semibold text-[#17643a] dark:border-[#286743] dark:bg-[#17472d]/50 dark:text-[#bdeacb]"
                >
                  “{publishedEvent}” and its ticket tiers were published successfully.
                </p>
              )}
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
                  href="/explore"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-[#dbe5dd] px-6 text-sm font-bold text-slate-600 transition hover:bg-white dark:border-white/10 dark:text-white/70 dark:hover:bg-white/5"
                >
                  Cancel
                </Link>
              </div>
            </div>

            <aside className="rounded-2xl border border-[#e1e9e3] bg-white p-5 dark:border-white/10 dark:bg-white/[0.04] sm:p-6">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold">Ticket settings</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
                    Currency: NGN · Instant Paystack & bank payout
                  </p>
                </div>
                <span className="rounded-full bg-[#e8f5eb] px-3 py-1 text-[11px] font-bold text-[#168248] dark:bg-[#17472d] dark:text-[#bdeacb]">
                  NGN (₦)
                </span>
              </div>

              <div className="grid grid-cols-3 rounded-full bg-[#eef5f0] p-1 dark:bg-white/5">
                {(["FREE", "PAID", "MIXED"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTicketModeAndPrices(mode)}
                    aria-pressed={ticketMode === mode}
                    className={`h-9 rounded-full text-xs font-bold transition ${
                      ticketMode === mode
                        ? "bg-[#06301c] text-white shadow-sm"
                        : "text-slate-600 hover:text-[#06301c] dark:text-white/60 dark:hover:text-white"
                    }`}
                  >
                    {mode.charAt(0) + mode.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              <p className="mt-3 rounded-xl bg-[#e7f5eb] px-3 py-3 text-xs leading-5 text-[#285c3e] dark:bg-[#17472d]/60 dark:text-[#c0e8cc]">
                <CircleDollarSign size={15} className="mr-1 inline-block align-[-3px]" />
                {ticketMode === "FREE"
                  ? "Free mode: every ticket is free and guests can reserve at no cost."
                  : ticketMode === "PAID"
                    ? "Paid mode: every ticket has a price in Nigerian naira."
                    : "Mixed mode: add free admission and paid tickets together."}
              </p>

              <div className="mt-4 rounded-xl border border-[#e1e9e3] bg-[#f7faf7] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold">Service fee (3.5% + ₦100)</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-white/50">
                      Choose who covers the Spotpass processing fee.
                    </p>
                  </div>
                  <div className="flex shrink-0 rounded-full bg-white p-1 dark:bg-white/5">
                    {(["BUYER", "ORGANIZER"] as const).map((payer) => (
                      <button
                        key={payer}
                        type="button"
                        onClick={() => setServiceFeePayer(payer)}
                        aria-pressed={serviceFeePayer === payer}
                        className={`rounded-full px-2.5 py-1.5 text-[10px] font-bold transition ${
                          serviceFeePayer === payer
                            ? "bg-[#06301c] text-white"
                            : "text-slate-500 dark:text-white/55"
                        }`}
                      >
                        {payer === "BUYER" ? "Buyer pays" : "I cover fee"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 border-b border-[#e8eee9] pb-5 dark:border-white/10">
                <div className="mb-3 grid grid-cols-[minmax(0,1.3fr)_minmax(90px,1fr)_minmax(90px,1fr)] gap-2">
                  <label className="text-[11px] font-bold">
                    Ticket name
                    <input
                      value={ticketDraft.name}
                      maxLength={80}
                      onChange={(event) =>
                        setTicketDraft((current) => ({ ...current, name: event.target.value }))
                      }
                      placeholder="e.g. VIP ticket"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#dbe5dd] bg-white px-3 text-xs font-medium outline-none focus:border-[#29975a] dark:border-white/10 dark:bg-white/[0.04]"
                    />
                  </label>
                  <label className="text-[11px] font-bold">
                    Price (₦)
                    <input
                      type="number"
                      min="0"
                      max="99999999.99"
                      step="0.01"
                      disabled={ticketMode === "FREE"}
                      value={ticketMode === "FREE" ? "0" : ticketDraft.price}
                      onChange={(event) =>
                        setTicketDraft((current) => ({ ...current, price: event.target.value }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#dbe5dd] bg-white px-3 text-xs font-medium outline-none focus:border-[#29975a] disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.04]"
                    />
                  </label>
                  <label className="text-[11px] font-bold">
                    Quantity
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      step="1"
                      value={ticketDraft.quantity}
                      onChange={(event) =>
                        setTicketDraft((current) => ({ ...current, quantity: event.target.value }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#dbe5dd] bg-white px-3 text-xs font-medium outline-none focus:border-[#29975a] dark:border-white/10 dark:bg-white/[0.04]"
                    />
                  </label>
                </div>
                <label className="block text-[11px] font-bold">
                  Short description
                  <input
                    value={ticketDraft.description}
                    maxLength={300}
                    onChange={(event) =>
                      setTicketDraft((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    placeholder="What does this ticket include?"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#dbe5dd] bg-white px-3 text-xs font-medium outline-none focus:border-[#29975a] dark:border-white/10 dark:bg-white/[0.04]"
                  />
                </label>
                <div className="mt-3">
                  <p className="mb-2 text-[11px] font-bold">Ticket perks</p>
                  <div className="flex flex-wrap gap-1.5">
                    {TICKET_PERKS.map((perk) => {
                      const selected = ticketDraft.perks.includes(perk);
                      return (
                        <button
                          key={perk}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setTicketDraft((current) => ({
                              ...current,
                              perks: selected
                                ? current.perks.filter((item) => item !== perk)
                                : [...current.perks, perk],
                            }))
                          }
                          className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${
                            selected
                              ? "border-[#b9dfc5] bg-[#e6f4ea] text-[#286743] dark:border-[#286743] dark:bg-[#17472d] dark:text-[#bdeacb]"
                              : "border-[#e1e9e3] text-slate-500 dark:border-white/10 dark:text-white/55"
                          }`}
                        >
                          {selected ? "✓ " : ""}
                          {perk}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  {editingTicketId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTicketId(null);
                        setTicketDraft({
                          id: "",
                          name: "",
                          price: ticketMode === "PAID" ? "500" : "0",
                          quantity: "100",
                          description: "",
                          perks: [],
                        });
                      }}
                      className="h-9 rounded-full px-4 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:text-white/60 dark:hover:bg-white/5"
                    >
                      Cancel edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={saveTicketDraft}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#06301c] px-4 text-xs font-bold text-white transition hover:bg-[#0b6336]"
                  >
                    {editingTicketId ? <Check size={14} /> : <Plus size={14} />}
                    {editingTicketId ? "Save changes" : "Add ticket"}
                  </button>
                </div>
              </div>

              <div className="pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold">Added tickets</h3>
                  <span className="text-[10px] text-slate-400">Click a tier to edit or remove</span>
                </div>
                {tickets.length ? (
                  <ul className="space-y-2">
                    {tickets.map((ticket) => (
                      <li
                        key={ticket.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#e1e9e3] bg-[#f7faf7] px-3 py-3 dark:border-white/10 dark:bg-white/[0.03]"
                      >
                        <button
                          type="button"
                          onClick={() => editTicket(ticket)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="flex items-center gap-2 text-xs font-bold">
                            <span className="truncate">{ticket.name}</span>
                            <span className="shrink-0 rounded-full bg-[#e5f4e9] px-2 py-0.5 text-[9px] font-bold text-[#168248] dark:bg-[#17472d] dark:text-[#bdeacb]">
                              {Number(ticket.price) === 0
                                ? "Free"
                                : `₦${Number(ticket.price).toLocaleString("en-NG")}`}
                            </span>
                          </span>
                          <span className="mt-1 block truncate text-[10px] text-slate-500 dark:text-white/50">
                            {ticket.description || `${ticket.quantity} available`}
                            {ticket.description ? ` · ${ticket.quantity} available` : ""}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => editTicket(ticket)}
                            aria-label={`Edit ${ticket.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-[#168248] dark:text-white/55 dark:hover:bg-white/10"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeTicket(ticket.id)}
                            aria-label={`Remove ${ticket.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:text-white/55 dark:hover:bg-red-400/10 dark:hover:text-red-300"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-[#dbe5dd] px-4 py-6 text-center text-xs text-slate-500 dark:border-white/10 dark:text-white/50">
                    Add a ticket tier to publish your event.
                  </p>
                )}
              </div>
            </aside>
          </form>
        </div>
      </main>
    </>
  );
}
