import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Plus, Search } from "lucide-react";
import type { EventCardData } from "@/components/EventCard";
import EventCard from "@/components/EventCard";
import Navbar from "@/components/Navbar";
import { prisma } from "@/lib/prisma";

const CITY_FILTERS = [
  { value: "all", label: "All Cities" },
  { value: "lagos", label: "Lagos" },
  { value: "ile-ife", label: "Ile Ife" },
  { value: "abuja", label: "Abuja" },
  { value: "osogbo", label: "Osogbo" },
] as const;

const CATEGORY_FILTERS = [
  { value: "all", label: "All" },
  { value: "music", label: "Music" },
  { value: "conference", label: "Conference" },
  { value: "concert", label: "Concert" },
] as const;

type ExplorePageProps = {
  searchParams: Promise<{
    q?: string | string[];
    city?: string | string[];
    category?: string | string[];
  }>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function inferCategory(title: string, description: string | null) {
  const text = `${title} ${description ?? ""}`.toLocaleLowerCase();

  if (/\b(conference|summit|forum|workshop|seminar|symposium)\b/.test(text)) {
    return "Conference";
  }
  if (/\b(concert|festival|live show)\b/.test(text)) {
    return "Concert";
  }
  if (/\b(music|afrobeats?|acoustic|dj|jazz|gospel|choir|beats?)\b/.test(text)) {
    return "Music";
  }

  return "Event";
}

function matchesCity(location: string, city: string) {
  const normalized = location.toLocaleLowerCase();

  switch (city) {
    case "lagos":
      return /\blagos\b/.test(normalized);
    case "ile-ife":
      return /\bile[\s-]*ife\b/.test(normalized);
    case "abuja":
      return /\babuja\b/.test(normalized);
    case "osogbo":
      return /\bosogbo\b/.test(normalized);
    default:
      return true;
  }
}

function exploreHref(query: string, city: string, category: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (city !== "all") params.set("city", city);
  if (category !== "all") params.set("category", category);

  const search = params.toString();
  return search ? `/explore?${search}` : "/explore";
}

function ExploreLoading() {
  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-14 pt-8 sm:px-6 sm:pt-10">
      <header className="mb-6">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
          Live across Nigeria
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white sm:text-4xl">
          Explore what&apos;s happening tonight.
        </h1>
      </header>
      <div
        role="status"
        className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
      >
        Loading upcoming events...
      </div>
    </main>
  );
}

function getDatabaseErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    const record = current as { code?: unknown; cause?: unknown };
    if (typeof record.code === "string") return record.code;
    current = record.cause;
  }
}

function isTransientDatabaseConnectionError(error: unknown) {
  const code = getDatabaseErrorCode(error);
  if (
    code &&
    [
      "P1001",
      "P1002",
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "ENOTFOUND",
    ].includes(code)
  ) {
    return true;
  }

  return (
    error instanceof Error &&
    /can't reach database server|connection terminated|connection timeout|could not connect to server/i.test(
      error.message,
    )
  );
}

async function findUpcomingEventsWithRetry() {
  const cutoff = new Date(Date.now() - 2 * 3_600_000);
  const query = () =>
    prisma.event.findMany({
      where: {
        isPublic: true,
        status: "PUBLISHED",
        OR: [{ endsAt: { gte: new Date() } }, { startsAt: { gte: cutoff } }],
      },
      orderBy: { startsAt: "asc" },
      include: {
        organizer: { select: { name: true } },
        ticketTiers: { where: { price: { gt: 0 } }, select: { price: true } },
        orders: {
          where: { status: "PAID" },
          select: {
            _count: {
              select: {
                tickets: { where: { status: { in: ["VALID", "USED"] } } },
              },
            },
          },
        },
      },
    });

  for (let attempt = 0; ; attempt++) {
    try {
      return await query();
    } catch (error) {
      if (attempt >= 2 || !isTransientDatabaseConnectionError(error)) {
        throw error;
      }

      const delayMs = 500 * 2 ** attempt;
      console.warn(
        `Explore database connection failed; retrying in ${delayMs}ms (attempt ${attempt + 2}/3).`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export default function ExplorePage({ searchParams }: ExplorePageProps) {
  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:bg-[radial-gradient(ellipse_at_top,#103522_0%,#0B1B12_35%,#07140D_100%)] dark:text-[#ECF8F0]">
      <Navbar />
      <Suspense fallback={<ExploreLoading />}>
        <ExploreEvents searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ExploreEvents({ searchParams }: ExplorePageProps) {
  await connection();

  const params = await searchParams;
  const query = firstParam(params.q).trim();
  const cityParam = firstParam(params.city);
  const categoryParam = firstParam(params.category);
  const selectedCity = CITY_FILTERS.some((filter) => filter.value === cityParam)
    ? cityParam || "all"
    : "all";
  const selectedCategory = CATEGORY_FILTERS.some(
    (filter) => filter.value === categoryParam,
  )
    ? categoryParam || "all"
    : "all";

  let events: EventCardData[] = [];
  let loadError = false;

  try {
    const rows = await findUpcomingEventsWithRetry();

    events = rows.map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      location: event.location ?? "",
      locationType: event.locationType,
      coverImageUrl: event.coverImageUrl,
      startsAt: event.startsAt.toISOString(),
      ticketPrices: event.ticketTiers.map((tier) => Number(tier.price)),
      attendeeCount: event.orders.reduce(
        (total, order) => total + order._count.tickets,
        0,
      ),
      organizerFirstName: event.organizer?.name?.trim().split(/\s+/)[0] || null,
      category: inferCategory(event.title, event.description),
    }));
  } catch (error) {
    console.error("Explore events could not be loaded.", error);
    loadError = true;
  }

  const filteredEvents = events.filter((event) => {
    const matchesSearch =
      !query ||
      `${event.title} ${event.description ?? ""} ${event.location} ${event.category}`
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase());
    const matchesSelectedCity =
      selectedCity === "all" || matchesCity(event.location, selectedCity);
    const matchesSelectedCategory =
      selectedCategory === "all" ||
      event.category.toLocaleLowerCase() === selectedCategory;

    return matchesSearch && matchesSelectedCity && matchesSelectedCategory;
  });

  return (
      <main className="mx-auto max-w-[1180px] px-4 pb-14 pt-8 sm:px-6 sm:pt-10">
        <header className="mb-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
              Live across Nigeria
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white sm:text-4xl">
              Explore what&apos;s happening tonight.
            </h1>
          </div>
          <Link
            href="/organizer/create"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#06301C] px-5 text-sm font-bold text-white transition hover:bg-[#0A4429] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0FA958] sm:self-auto"
          >
            <Plus size={16} aria-hidden="true" />
            Create event
          </Link>
        </header>

        <section
          aria-label="Search and filter events"
          className="rounded-3xl border border-[#E6EFE9] bg-white p-4 shadow-[0_10px_30px_rgba(6,48,28,0.05)] dark:border-white/10 dark:bg-[#10251a] sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <form action="/explore" method="get" className="min-w-0 flex-1">
              <label className="flex h-11 min-w-0 items-center gap-2 rounded-full border border-[#E3ECE6] bg-[#F7FAF8] px-4 text-slate-500 focus-within:border-[#0FA958] dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                <Search size={16} className="shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  name="q"
                  defaultValue={query}
                  placeholder="Search Afrobeats, OAU Quad, Landmark..."
                  aria-label="Search upcoming events"
                  className="min-w-0 flex-1 bg-transparent text-sm text-[#06301C] outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-white/40"
                />
              </label>
              <input type="hidden" name="city" value={selectedCity} />
              <input type="hidden" name="category" value={selectedCategory} />
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-white/60">
                City:
              </span>
              {CITY_FILTERS.map((filter) => {
                const active = selectedCity === filter.value;
                return (
                  <Link
                    key={filter.value}
                    href={exploreHref(query, filter.value, selectedCategory)}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-3 py-2 text-[11px] font-bold transition ${
                      active
                        ? "bg-[#06301C] text-white"
                        : "bg-[#EEF5F0] text-slate-600 hover:bg-[#E3F3E9] dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10"
                    }`}
                  >
                    {filter.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-col justify-between gap-3 border-t border-[#E8EFEA] pt-4 sm:flex-row sm:items-center dark:border-white/10">
            <div className="flex flex-wrap gap-2">
              {CATEGORY_FILTERS.map((filter) => {
                const active = selectedCategory === filter.value;
                return (
                  <Link
                    key={filter.value}
                    href={exploreHref(query, selectedCity, filter.value)}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-4 py-2 text-[11px] font-bold transition ${
                      active
                        ? "bg-[#06301C] text-white"
                        : "bg-[#EEF5F0] text-slate-600 hover:bg-[#E3F3E9] dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10"
                    }`}
                  >
                    {filter.label}
                  </Link>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-white/60">
              Showing {filteredEvents.length} upcoming{" "}
              {filteredEvents.length === 1 ? "event" : "events"}
            </p>
          </div>
        </section>

        <div className="mb-4 mt-8 flex items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#06301C] dark:text-white sm:text-xl">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#0FA958]"
            />
            Happening soon
          </h2>
          <span className="text-xs text-slate-500 dark:text-white/60">
            Live ticket drops
          </span>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm dark:border-red-400/20 dark:bg-[#10251a]"
          >
            <p className="text-base font-bold text-[#06301C] dark:text-white">
              Events couldn&apos;t be loaded right now.
            </p>
            <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
              Please refresh the page to try again.
            </p>
          </div>
        ) : filteredEvents.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {filteredEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center shadow-sm dark:border-white/10 dark:bg-[#10251a]">
            <p className="text-base font-bold text-[#06301C] dark:text-white">
              {events.length === 0
                ? "No upcoming events yet."
                : "No events match these filters."}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-white/60">
              {events.length === 0
                ? "Be the first to host something. New public events will appear here as soon as they are created."
                : "Try another search or clear the filters to see more events."}
            </p>
            {events.length === 0 ? (
              <Link
                href="/organizer/create"
                className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#06301C] px-5 text-sm font-bold text-white transition hover:bg-[#0A4429]"
              >
                <Plus size={15} aria-hidden="true" />
                Create the first event
              </Link>
            ) : (
              <Link
                href="/explore"
                className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#06301C] px-5 text-sm font-bold text-white transition hover:bg-[#0A4429]"
              >
                Clear filters
              </Link>
            )}
          </div>
        )}
      </main>
  );
}
