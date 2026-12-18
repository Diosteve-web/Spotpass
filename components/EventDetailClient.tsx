"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  LocateFixed,
  MessageCircle,
  Navigation,
  Send,
  Share2,
  Ticket,
  UserRound,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { getDisplayErrorMessage } from "@/lib/error-message";
import type { MapPoint } from "@/components/MapLibreRouteMap";

const EventRouteMap = dynamic(() => import("@/components/MapLibreRouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-52 items-center justify-center rounded-2xl border border-[#DCE8E0] bg-[#EEF5F0] text-xs font-medium text-slate-500">
      Loading interactive map...
    </div>
  ),
});

export type EventTierItem = {
  id: string;
  name: string;
  description: string | null;
  perks: string[];
  price: number;
  quantity: number;
  sold: number;
};

export type ChatMessageItem = {
  id: string;
  eventId: string;
  senderId: string;
  senderName: string;
  role: "ORGANIZER" | "ATTENDEE" | "SYSTEM";
  content: string;
  createdAt: string;
};

export type EventDetailProps = {
  event: {
    id: string;
    title: string;
    description: string | null;
    location: string;
    city: string | null;
    locationType: "IN_PERSON" | "VIRTUAL";
    coverImageUrl: string | null;
    startsAt: string;
    latitude: number | null;
    longitude: number | null;
    organizerName: string;
    attendeeCount: number;
    pricingBadge: string;
  };
  tiers: EventTierItem[];
  initialMessages: ChatMessageItem[];
};

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

function formatTimeShort(iso: string) {
  return new Intl.DateTimeFormat("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Lagos",
  }).format(new Date(iso));
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function EventDetailClient({
  event,
  tiers,
  initialMessages,
}: EventDetailProps) {
  const supabase = useMemo(() => createClient(), []);
  const [selectedTierId, setSelectedTierId] = useState(tiers[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [messages, setMessages] = useState<ChatMessageItem[]>(initialMessages);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState("");

  const [userPoint, setUserPoint] = useState<MapPoint | null>(null);
  const [locating, setLocating] = useState(false);

  const selectedTier = tiers.find((t) => t.id === selectedTierId) ?? tiers[0];
  const total = (selectedTier?.price ?? 0) * quantity;

  const venueLat = event.latitude ?? 6.4281;
  const venueLng = event.longitude ?? 3.4219;
  const venuePoint: MapPoint = {
    lat: venueLat,
    lng: venueLng,
    label: event.location || event.title,
  };

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserPoint({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: "Your current GPS location",
          });
        },
        () => {
          // User denied or unavailable; they can click Locate me anytime.
        },
        { enableHighAccuracy: true, timeout: 8000 },
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    const channel = supabase
      .channel(`event-chat-${event.id}`)
      .on("broadcast", { event: "message" }, (payload) => {
        const incoming = payload.payload as ChatMessageItem | undefined;
        if (!incoming?.id || incoming.eventId !== event.id) return;
        setMessages((prev) => {
          const uniqueMessages = new Map(prev.map((message) => [message.id, message]));
          uniqueMessages.set(incoming.id, incoming);
          return [...uniqueMessages.values()].sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt),
          );
        });
      })
      .subscribe((status) => {
        if (!active || status !== "SUBSCRIBED") return;
        void axios
          .get<{ messages: ChatMessageItem[] }>("/api/chat/message", {
            params: { eventId: event.id },
          })
          .then(({ data }) => {
            if (!active) return;
            setMessages((prev) => {
              const uniqueMessages = new Map(prev.map((message) => [message.id, message]));
              for (const message of data.messages) {
                uniqueMessages.set(message.id, message);
              }
              return [...uniqueMessages.values()].sort((a, b) =>
                a.createdAt.localeCompare(b.createdAt),
              );
            });
          })
          .catch(() => {
            // Keep the messages already on screen if history cannot refresh.
          });
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, event.id]);

  function handleLocateMe() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: "Your current GPS location",
        });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function handleSendChat(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content || sendingChat) return;

    setSendingChat(true);
    setChatError("");
    try {
      const { data } = await axios.post<{ message: ChatMessageItem }>(
        "/api/chat/message",
        { eventId: event.id, content },
      );
      setMessages((prev) => {
        const uniqueMessages = new Map(prev.map((message) => [message.id, message]));
        uniqueMessages.set(data.message.id, data.message);
        return [...uniqueMessages.values()].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt),
        );
      });
      setChatInput("");
    } catch (err) {
      setChatError(getDisplayErrorMessage(err, "Could not send message."));
    } finally {
      setSendingChat(false);
    }
  }

  const distanceKm = userPoint
    ? haversineKm(userPoint.lat, userPoint.lng, venueLat, venueLng)
    : null;
  const estMinutes = distanceKm !== null ? Math.max(2, Math.round(distanceKm * 3.2)) : null;

  const formattedDate = new Intl.DateTimeFormat("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(new Date(event.startsAt));

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join me at ${event.title} (${event.location}). Pin: https://www.google.com/maps/search/?api=1&query=${venueLat},${venueLng}`,
  )}`;

  const checkoutHref = selectedTier
    ? `/events/${event.id}/checkout?tierId=${encodeURIComponent(selectedTier.id)}&qty=${quantity}`
    : `/events/${event.id}/checkout`;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-[#06301C] p-5 text-white shadow-[0_18px_45px_rgba(6,48,28,0.2)] sm:p-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="relative h-56 overflow-hidden rounded-2xl bg-[#0D4429] lg:col-span-5 lg:h-64">
            {event.coverImageUrl ? (
              <Image
                src={event.coverImageUrl}
                alt={event.title}
                fill
                unoptimized
                className="object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-white/60">
                <CalendarDays size={48} />
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#06301C]">
                <Clock size={12} />
                {formattedDate}
              </span>
              <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-[11px] font-bold text-[#06301C]">
                {event.pricingBadge}
              </span>
              {event.city && (
                <span className="rounded-full bg-[#0FA958] px-3 py-1 text-[11px] font-bold text-white">
                  {event.city}
                </span>
              )}
            </div>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
              {event.title}
            </h1>

            <p className="mt-2 text-sm text-white/80">
              {event.locationType === "VIRTUAL"
                ? "Virtual event"
                : event.location || "Venue to be announced"}{" "}
              · Hosted by <span className="font-semibold text-white">{event.organizerName}</span>
            </p>

            <div className="mt-4 flex items-center gap-2.5">
              <div className="flex -space-x-2" aria-hidden="true">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#06301C] bg-[#D8F0E0] text-[#06301C]">
                  <UserRound size={13} />
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#06301C] bg-[#E8F5E9] text-[#06301C]">
                  <UserRound size={13} />
                </span>
              </div>
              <span className="rounded-full bg-[#0FA958]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#9BE0B4]">
                +{event.attendeeCount}
              </span>
              <span className="text-xs text-white/75">
                {event.attendeeCount === 0
                  ? "Be the first to grab a pass"
                  : `${event.attendeeCount} going`}
              </span>
            </div>

            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link
                href={checkoutHref}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-xs font-extrabold text-[#06301C] transition hover:bg-[#E8F5E9]"
              >
                <Ticket size={14} />
                Buy Ticket
              </Link>
              {event.locationType === "IN_PERSON" && (
                <Link
                  href={`/events/${event.id}/directions`}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#E8F5E9] px-5 text-xs font-extrabold text-[#06301C] transition hover:bg-white"
                >
                  <Navigation size={14} />
                  Get Directions
                </Link>
              )}
              <Link
                href={`/events/${event.id}/chat`}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <MessageCircle size={14} />
                Live Chat
              </Link>
              <Link
                href="/organizer/dashboard"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <Wallet size={14} />
                Event Payout
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Body */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Select Tickets + Shortest Route Map */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
                Select tickets
              </h2>
              <span className="text-xs font-semibold text-slate-400">NGN (₦)</span>
            </div>

            {tiers.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-[#F7FAF8] p-4 text-sm text-slate-500">
                No ticket tiers have been added yet.
              </p>
            ) : (
              <>
                <div className="mt-4 space-y-3">
                  {tiers.map((tier) => {
                    const active = selectedTier?.id === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSelectedTierId(tier.id)}
                        className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition ${
                          active
                            ? "border-[#06301C] bg-[#F3FAF5] dark:border-[#0FA958] dark:bg-[#153524]"
                            : "border-[#E6EFE9] bg-white hover:border-[#0FA958] dark:border-white/10 dark:bg-white/5"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#06301C] dark:text-white">
                              {tier.name}
                            </span>
                            {tier.price === 0 && (
                              <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-bold text-[#06301C]">
                                Free
                              </span>
                            )}
                            {tier.perks.slice(0, 2).map((perk) => (
                              <span
                                key={perk}
                                className="rounded-full bg-[#EEF5F0] px-2.5 py-0.5 text-[10px] font-semibold text-[#06301C]"
                              >
                                {perk}
                              </span>
                            ))}
                          </div>
                          {tier.description && (
                            <p className="mt-1 truncate text-xs text-slate-500 dark:text-white/60">
                              {tier.description}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-extrabold text-[#06301C] dark:text-white">
                          {formatNaira(tier.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#F7FAF8] p-4 dark:bg-white/5">
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE8E0] bg-white text-sm font-bold text-[#06301C]"
                      >
                        -
                      </button>
                      <span className="text-xs font-bold text-slate-600 dark:text-white/80">
                        {quantity} × {selectedTier?.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE8E0] bg-white text-sm font-bold text-[#06301C]"
                      >
                        +
                      </button>
                    </div>
                    <p className="mt-1 text-lg font-extrabold text-[#06301C] dark:text-white">
                      Total: {formatNaira(total)}
                    </p>
                  </div>

                  <Link
                    href={checkoutHref}
                    className="inline-flex h-11 items-center justify-center rounded-full bg-[#06301C] px-6 text-sm font-bold text-white transition hover:bg-[#0A4429]"
                  >
                    Buy Ticket
                  </Link>
                </div>
              </>
            )}
          </section>

          {event.locationType === "IN_PERSON" && (
            <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-[#06301C] dark:text-white">
                  <Navigation size={16} className="text-[#0FA958]" />
                  Get Shortest Route
                </h2>
                <div className="flex items-center gap-2">
                  {distanceKm !== null && estMinutes !== null && (
                    <span className="text-xs font-bold text-slate-500">
                      {distanceKm.toFixed(1)} km · {estMinutes} mins
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleLocateMe}
                    className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-3 py-1 text-[11px] font-bold text-[#06301C]"
                  >
                    <LocateFixed size={12} />
                    {locating ? "Locating..." : userPoint ? "GPS Active" : "Use My Location"}
                  </button>
                </div>
              </div>

              <EventRouteMap
                userPoint={userPoint}
                venuePoint={venuePoint}
                heightClass="h-52"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-white/60">
                  {userPoint
                    ? "Showing your current GPS location and route to the venue."
                    : "Allow GPS or open full directions to see your live route."}
                </p>
                <div className="flex items-center gap-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#06301C] px-4 text-xs font-bold text-white"
                  >
                    <Share2 size={13} />
                    Share on WhatsApp
                  </a>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Event Live Chat Preview */}
        <aside className="lg:col-span-5">
          <section className="flex h-full flex-col rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E8EFEA] pb-3 dark:border-white/10">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#06301C] dark:text-white">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0FA958]" />
                Event Live Chat
              </h2>
              <Link
                href={`/events/${event.id}/chat`}
                className="text-xs font-bold text-[#0FA958] hover:underline"
              >
                Full screen
              </Link>
            </div>

            <div className="my-4 flex-1 space-y-3 overflow-y-auto max-h-[380px] pr-1">
              {messages.length === 0 ? (
                <div className="rounded-2xl bg-[#F7FAF8] p-4 text-center text-xs text-slate-500 dark:bg-white/5 dark:text-white/60">
                  No messages in the last 24 hours. Say hello to attendees!
                </div>
              ) : (
                messages.map((msg) =>
                  msg.role === "SYSTEM" ? (
                    <div
                      key={msg.id}
                      className="rounded-xl bg-[#E8F5E9] px-3 py-2 text-xs font-semibold text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]"
                    >
                      {msg.content}
                    </div>
                  ) : (
                    <div
                      key={msg.id}
                      className="rounded-2xl bg-[#F7FAF8] p-3 dark:bg-white/5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#06301C] dark:text-white">
                            {msg.senderName}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              msg.role === "ORGANIZER"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-[#E8F5E9] text-[#06301C]"
                            }`}
                          >
                            {msg.role === "ORGANIZER" ? "Host" : "Attendee"}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {formatTimeShort(msg.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-white/75">
                        {msg.content}
                      </p>
                    </div>
                  ),
                )
              )}
            </div>

            {chatError && (
              <p className="mb-2 text-xs font-medium text-red-600">{chatError}</p>
            )}

            <form onSubmit={handleSendChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={1000}
                placeholder="Say hello to attendees..."
                className="h-10 min-w-0 flex-1 rounded-full border border-[#DCE8E0] bg-[#F7FAF8] px-4 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#06301C] text-white transition hover:bg-[#0A4429] disabled:opacity-60"
              >
                <Send size={14} />
              </button>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
