import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock, MapPin, UserRound } from "lucide-react";

export type EventCardData = {
  id: string;
  title: string;
  description: string | null;
  location: string;
  locationType: "IN_PERSON" | "VIRTUAL";
  coverImageUrl: string | null;
  startsAt: string;
  ticketPrices: number[];
  attendeeCount: number;
  organizerFirstName?: string | null;
  category: string;
};

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

function getPricing(ticketPrices: number[]) {
  if (ticketPrices.length === 0) {
    return { badge: "Tickets soon", price: "Price to be announced" };
  }

  const prices = ticketPrices.map(Number).filter(Number.isFinite);
  if (prices.length === 0) {
    return { badge: "Tickets soon", price: "Price to be announced" };
  }

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const allFree = prices.every((price) => price === 0);
  const allPaid = prices.every((price) => price > 0);

  if (allFree) {
    return { badge: "Free", price: `${formatNaira(0)} · Free RSVP` };
  }

  if (allPaid) {
    return {
      badge: "Paid",
      price: min === max ? formatNaira(min) : `${formatNaira(min)} - ${formatNaira(max)}`,
    };
  }

  return { badge: "Free / Mixed", price: `${formatNaira(0)} - ${formatNaira(max)}` };
}

function formatStartTime(value: string) {
  const startsAt = new Date(value);
  const hoursUntilStart = (startsAt.getTime() - Date.now()) / 3_600_000;

  if (hoursUntilStart < 1) {
    const minutes = Math.max(1, Math.ceil(hoursUntilStart * 60));
    return hoursUntilStart <= 0 ? "Starting now" : `Starts in ${minutes} min`;
  }

  if (hoursUntilStart < 24) {
    return `Starts in ${Math.ceil(hoursUntilStart)} hrs`;
  }

  const date = new Intl.DateTimeFormat("en-NG", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "Africa/Lagos",
  }).format(startsAt);
  const time = new Intl.DateTimeFormat("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Lagos",
  }).format(startsAt);

  return `${date} · ${time}`;
}

export default function EventCard({ event }: { event: EventCardData }) {
  const pricing = getPricing(event.ticketPrices);
  const location =
    event.locationType === "VIRTUAL"
      ? "Online event"
      : event.location || "Location to be announced";

  return (
    <Link
      href={`/events/${event.id}`}
      aria-label={`View ${event.title}`}
      className="group rounded-3xl border border-[#E6EFE9] bg-white p-3 shadow-[0_10px_30px_rgba(6,48,28,0.06)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_38px_rgba(6,48,28,0.1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0FA958] dark:border-white/10 dark:bg-[#10251a]"
    >
      <div className="relative h-52 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B4329] via-[#12613A] to-[#B7DCC3]">
        {event.coverImageUrl ? (
          <Image
            src={event.coverImageUrl}
            alt={`${event.title} event cover`}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            unoptimized
            className="object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            aria-label={`${event.title} cover image not provided`}
            className="flex h-full items-center justify-center text-white/80"
            role="img"
          >
            <CalendarDays size={42} strokeWidth={1.4} />
          </div>
        )}

        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/60 to-transparent" />
        <span className="absolute left-3 top-3 inline-flex max-w-[72%] items-center gap-1.5 truncate rounded-full bg-[#06301C]/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
          <Clock size={12} aria-hidden="true" />
          <span className="truncate">{formatStartTime(event.startsAt)}</span>
        </span>
        <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#06301C] backdrop-blur">
          {event.category}
        </span>
      </div>

      <div className="px-1.5 pb-1 pt-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="line-clamp-1 text-lg font-bold text-[#06301C] dark:text-white">
            {event.title}
          </h2>
          <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2.5 py-1 text-[10px] font-bold text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]">
            {pricing.badge}
          </span>
        </div>

        <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-white/60">
          <MapPin size={13} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{location}</span>
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E8EFEA] pt-3 dark:border-white/10">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex shrink-0 -space-x-2" aria-hidden="true">
              <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#D8F0E0] text-[#0B6035] dark:border-[#10251a] dark:bg-[#17472D] dark:text-[#BDEACB]">
                <UserRound size={13} />
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#E8F5E9] text-[#0B6035] dark:border-[#10251a] dark:bg-[#1A5632] dark:text-[#BDEACB]">
                <UserRound size={13} />
              </span>
            </div>
            <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2 py-1 text-[10px] font-bold text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]">
              +{event.attendeeCount}
            </span>
            <span className="truncate text-[11px] text-slate-500 dark:text-white/60">
              {event.attendeeCount === 0
                ? "Be the first to go"
                : event.organizerFirstName
                  ? `${event.organizerFirstName} & ${event.attendeeCount + 2} others going`
                  : `${event.attendeeCount} going`}
            </span>
          </div>
          <span className="shrink-0 text-right text-xs font-extrabold text-[#06301C] dark:text-white">
            {pricing.price}
          </span>
        </div>
      </div>
    </Link>
  );
}
