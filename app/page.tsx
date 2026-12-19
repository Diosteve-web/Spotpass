import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Check,
  GraduationCap,
  MapPin,
  Mic2,
  MoonStar,
  Music2,
  QrCode,
  Route,
} from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import EventCard, { type EventCardData } from "@/components/EventCard";
import Navbar from "@/components/Navbar";
import { getRecentCutoff } from "@/lib/get-recent-cutoff";
import { prisma } from "@/lib/prisma";

const HERO_POSTERS = [
  "/antag-fest.jpg",
  "/badagry-to-the-world.jpg",
  "/quad-rave.jpg",
];

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#12A44A]";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#06301C] transition-colors dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />

      <main>
        {/* ============================ HERO ============================ */}
        <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_45%,#F7FAF8_100%)] px-4 pb-20 pt-14 text-center transition-colors dark:bg-[radial-gradient(ellipse_at_top,#103522_0%,#0B1B12_45%,#07140D_100%)] sm:pt-20">
          <p className="mx-auto inline-block rounded-full border border-[#CFE8D8] bg-white/70 px-4 py-1.5 text-xs font-bold tracking-wide text-[#0B7A43] dark:border-white/10 dark:bg-white/5 dark:text-[#9BE0B4]">
            Lagos · Ile-Ife · Abuja · Osogbo
          </p>

          <h1 className="mx-auto mt-6 max-w-4xl text-[44px] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-[84px]">
            Live events, minus{" "}
            <span className="text-[#12A44A]">the guesswork.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-slate-600 dark:text-white/65 sm:text-lg">
            One place for everything happening around you: what&apos;s on
            tonight, who&apos;s going, the shortest route to the gate, and your
            QR ticket.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login?next=/explore"
              className={`flex h-12 items-center gap-2 rounded-full bg-[#06301C] px-8 text-sm font-bold text-white transition-colors hover:bg-[#0A4328] ${focusRing}`}
            >
              Explore events
              <ArrowRight size={16} />
            </Link>
          </div>

          {/* Categories on small screens (the floating cards are hidden there) */}
          <div className="mt-6 flex flex-wrap justify-center gap-2 md:hidden">
            {["Music", "Talks", "Nights", "Campus"].map((label) => (
              <Link
                key={label}
                href="/explore"
                className={`rounded-full border border-[#CFE8D8] bg-white px-4 py-2 text-xs font-bold dark:border-white/10 dark:bg-white/5 dark:text-white ${focusRing}`}
              >
                {label}
              </Link>
            ))}
          </div>

          {/* Stage: phone in the middle, posters and categories around it */}
          <div className="relative mx-auto mt-14 h-[600px] w-full max-w-[1100px]">
            {/* Phone */}
            <div className="absolute left-1/2 top-0 z-10 w-[300px] -translate-x-1/2 rounded-[36px] border-[7px] border-[#06301C] bg-[#F8FBF9] p-3 text-left shadow-[0_30px_70px_rgba(6,48,28,0.25)] dark:border-[#1B5A35] dark:bg-[#10251a]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-[11px] font-bold">
                  <MapPin size={12} className="text-[#0FA958]" />
                  Lagos, VI
                </div>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E3F3E9] text-[8px] font-extrabold dark:bg-[#17472D] dark:text-[#BDEACB]">
                  AO
                </span>
              </div>

              <div className="relative mt-3 aspect-[4/5] overflow-hidden rounded-2xl bg-[#06301C]">
                <Image
                  src={HERO_POSTERS[0]}
                  alt="Live event poster"
                  fill
                  priority
                  sizes="300px"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(6,48,28,0.92),rgba(6,48,28,0.1)_55%,transparent)]" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <h3 className="mt-2 text-lg font-extrabold leading-tight">
                    Find your next event
                  </h3>
                  <p className="mt-0.5 text-[11px] text-white/75">Discover what&apos;s happening near you</p>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-white/5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E3F3E9] text-[#0B7A43] dark:bg-[#17472D] dark:text-[#9BE0B4]">
                  <Route size={16} />
                </span>
                <div className="flex-1">
                  <p className="text-[11px] font-bold">Shortest route</p>
                  <p className="text-[9px] text-slate-400 dark:text-white/45">Find your way fast</p>
                </div>
                <ArrowRight size={14} className="text-slate-300 dark:text-white/40" />
              </div>
            </div>

            {/* Posters (hidden on small screens) */}
            <FloatingPoster
              src={HERO_POSTERS[2]}
              alt="Concert poster"
              className="left-[1%] top-6 w-[220px] -rotate-[7deg]"
            />
            <FloatingPoster
              src={HERO_POSTERS[1]}
              alt="Live event poster"
              className="right-[1%] top-4 w-[210px] rotate-[7deg]"
            />

            {/* Category cards */}
            <FloatingCategory
              className="left-[4%] top-[345px] -rotate-[6deg] bg-[#06301C] text-white"
              icon={<Music2 size={16} />}
              title="Music"
              detail="Concerts & parties"
            />
            <FloatingCategory
              className="left-[19%] top-[440px] rotate-[3deg] bg-[#DDF1E4] text-[#06301C] dark:bg-[#17472D] dark:text-[#ECF8F0]"
              icon={<Mic2 size={16} />}
              title="Talks"
              detail="Tech & network"
            />
            <FloatingCategory
              className="right-[4%] top-[335px] rotate-[6deg] bg-[#F9B22E] text-[#06301C]"
              icon={<MoonStar size={16} />}
              title="Nights"
              detail="Parties & vibes"
            />
            <FloatingCategory
              className="right-[19%] top-[440px] -rotate-[3deg] border border-slate-200 bg-white text-[#06301C] dark:border-white/10 dark:bg-[#10251a] dark:text-white"
              icon={<GraduationCap size={16} />}
              title="Campus"
              detail="OAU & Unilag"
            />
          </div>
        </section>

        {/* ======================== HAPPENING SOON ======================== */}
        <section className="mx-auto max-w-[1180px] px-4 py-16">
          <div className="flex items-end justify-between gap-4">
            <div className="text-left">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white sm:text-4xl">
                Happening soon
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
                Pick one, get your ticket, and we&apos;ll show you the way in.
              </p>
            </div>
            <Link
              href="/explore"
              className={`shrink-0 text-sm font-bold text-[#12A44A] hover:underline ${focusRing}`}
            >
              See all events
            </Link>
          </div>

          <div className="mt-8">
            <Suspense fallback={<HomeEventsLoading />}>
              <HomeEvents />
            </Suspense>
          </div>
        </section>

        {/* ========================== FEATURES ========================== */}
        <section className="mx-auto max-w-[1180px] px-4 pb-20 pt-6 text-center">
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            The city is already buzzing. It just needed somewhere to{" "}
            <span className="text-[#12A44A]">land.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-slate-500 dark:text-white/60 sm:text-base">
            Built for Nigerian hosts and attendees. Sell Free or Mixed NGN
            tickets, scan QR codes at the gate, and withdraw earnings straight
            to your bank.
          </p>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {/* Payouts */}
            <article className="rounded-[22px] border border-slate-100 bg-white p-3 text-left shadow-[0_6px_24px_rgba(6,48,28,0.05)] dark:border-white/10 dark:bg-[#0D2115]">
              <div className="relative h-[190px] overflow-hidden rounded-2xl bg-[#06301C] p-5 text-white">
                <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-white/10" />
                <span className="pointer-events-none absolute -bottom-16 -right-4 h-44 w-44 rounded-full bg-white/5" />
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-white/60">Available balance</p>
                  <span className="relative h-9 w-[132px] shrink-0 overflow-hidden rounded-md bg-white">
                    <Image
                      src="/logo.jpeg"
                      alt="Spotpass"
                      fill
                      sizes="132px"
                      className="object-cover"
                    />
                  </span>
                </div>
                <p className="mt-1 text-4xl font-extrabold">₦45,000</p>
                <div className="absolute bottom-5 left-5 flex gap-8 text-xs">
                  <div>
                    <p className="text-white/50">Total earned</p>
                    <p className="font-bold">₦45,000</p>
                  </div>
                  <div>
                    <p className="text-white/50">Withdrawn</p>
                    <p className="font-bold">₦0</p>
                  </div>
                </div>
              </div>
              <h3 className="mt-4 px-2 text-base font-extrabold">
                Instant NGN Payouts
              </h3>
              <p className="px-2 pb-2 pt-1 text-sm leading-5 text-slate-500 dark:text-white/60">
                Verify your Nigerian bank account and withdraw ticket sales
                anytime.
              </p>
            </article>

            {/* Gate check-in */}
            <article className="rounded-[22px] border border-slate-100 bg-white p-3 text-left shadow-[0_6px_24px_rgba(6,48,28,0.05)] dark:border-white/10 dark:bg-[#0D2115]">
              <div className="flex h-[190px] flex-col items-center justify-center rounded-2xl bg-[#06301C] text-white dark:bg-[#0A2918]">
                <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-white text-[#06301C]">
                  <QrCode size={34} />
                </span>
                <p className="mt-3 text-xs font-medium text-white/80">
                  Point camera at guest&apos;s QR code
                </p>
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-full bg-[#E3F3E9] px-3 py-1.5 text-xs font-semibold dark:bg-[#17472D] dark:text-[#BDEACB]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0FA958] text-white">
                  <Check size={10} strokeWidth={3} />
                </span>
                Valid. Let them in. — Ada Okafor
              </div>
              <h3 className="mt-3 px-2 text-base font-extrabold">
                One-Tap Gate Check-In
              </h3>
              <p className="px-2 pb-2 pt-1 text-sm leading-5 text-slate-500 dark:text-white/60">
                Each QR code works once. Search guests or export CSV in seconds.
              </p>
            </article>

            {/* Chat + route */}
            <article className="rounded-[22px] border border-slate-100 bg-white p-3 text-left shadow-[0_6px_24px_rgba(6,48,28,0.05)] dark:border-white/10 dark:bg-[#0D2115]">
              <div className="h-[190px] space-y-2 rounded-2xl bg-[#F1F7F3] p-3 dark:bg-[#10251a]">
                <div className="flex items-center gap-2 rounded-full bg-[#DDF1E4] px-3 py-1.5 text-xs font-semibold dark:bg-[#17472D] dark:text-[#BDEACB]">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0FA958] text-white">
                    <Check size={10} strokeWidth={3} />
                  </span>
                  Chinedu just got General Admission
                </div>
                <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-white/5">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-extrabold">SoundLagos</p>
                    <span className="rounded-full bg-[#F9B22E] px-2 py-0.5 text-[9px] font-bold">
                      Host
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-4 text-slate-500 dark:text-white/60">
                    Use Gate 2 off Water Corp Dr to skip traffic!
                  </p>
                </div>
              </div>
              <h3 className="mt-4 px-2 text-base font-extrabold">
                Live Chat &amp; Shortest Route
              </h3>
              <p className="px-2 pb-2 pt-1 text-sm leading-5 text-slate-500 dark:text-white/60">
                Coordinate with attendees, view arrival tips, and share pins on
                WhatsApp.
              </p>
            </article>
          </div>
        </section>

        {/* ============================ CTA ============================ */}
        <section className="mx-auto max-w-[1180px] px-4 pb-20">
          <div className="relative overflow-hidden rounded-[32px] bg-[#06301C] px-6 py-14 text-center text-white dark:bg-[#0D2B1A] sm:px-12 sm:py-16">
            <span className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full border border-white/10" />
            <span className="pointer-events-none absolute -bottom-24 -right-10 h-72 w-72 rounded-full bg-[#0FA958]/20" />
            <h2 className="relative mx-auto max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Hosting something big? Put it on Spotpass.
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-sm leading-6 text-white/70 sm:text-base">
              Upload your poster, set your ticket prices in naira, and let
              guests find the way in.
            </p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/login?next=/organizer/create"
                className={`flex h-12 items-center gap-2 rounded-full bg-[#F9B22E] px-7 text-sm font-bold text-[#06301C] transition-colors hover:bg-[#FFC24D] ${focusRing}`}
              >
                Host an event
                <ArrowRight size={16} />
              </Link>
              <Link
                href="/explore"
                className={`flex h-12 items-center rounded-full border border-white/25 px-7 text-sm font-bold text-white transition-colors hover:bg-white/10 ${focusRing}`}
              >
                Explore Events
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-white/45">
        © 2026 Spotpass. Lagos, Ile-Ife, Abuja and Osogbo.
      </footer>
    </div>
  );
}

function HomeEventsLoading() {
  return (
    <div
      role="status"
      className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
    >
      Loading upcoming events...
    </div>
  );
}

async function HomeEvents() {
  await connection();

  const now = getRecentCutoff(0);
  let events: EventCardData[];

  try {
    const rows = await prisma.event.findMany({
      where: {
        isPublic: true,
        status: "PUBLISHED",
        OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }],
      },
      orderBy: { startsAt: "asc" },
      take: 4,
      include: {
        organizer: { select: { name: true } },
        ticketTiers: { select: { price: true } },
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
      category: event.category,
    }));
  } catch (error) {
    console.error("Home events could not be loaded.", error);
    return (
      <div
        role="alert"
        className="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm dark:border-red-400/20 dark:bg-[#10251a]"
      >
        <p className="text-base font-bold text-[#06301C] dark:text-white">
          Events couldn&apos;t be loaded right now.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
          Please refresh the page or explore events again shortly.
        </p>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center shadow-sm dark:border-white/10 dark:bg-[#10251a]">
        <p className="text-base font-bold text-[#06301C] dark:text-white">
          No upcoming events yet.
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-white/60">
          Public events will appear here as soon as organizers publish them.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {events.map((event) => (
        <EventCard key={event.id} event={event} />
      ))}
    </div>
  );
}

/* ----------------------------- Components ----------------------------- */

function FloatingPoster({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  return (
    <div
      className={`absolute hidden aspect-[4/5] overflow-hidden rounded-2xl border-[5px] border-white shadow-[0_20px_45px_rgba(6,48,28,0.22)] dark:border-[#10251a] md:block ${className}`}
    >
      <Image src={src} alt={alt} fill sizes="220px" className="object-cover" />
    </div>
  );
}

function FloatingCategory({
  className,
  icon,
  title,
  detail,
}: {
  className: string;
  icon: ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <div
      className={`absolute hidden w-[170px] items-center gap-3 rounded-2xl px-4 py-4 text-left shadow-[0_12px_28px_rgba(6,48,28,0.12)] md:flex ${className}`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-[#06301C] dark:bg-black/15 dark:text-current">
        {icon}
      </span>
      <div>
        <p className="text-sm font-extrabold">{title}</p>
        <p className="mt-0.5 text-[10px] opacity-65">{detail}</p>
      </div>
    </div>
  );
}
