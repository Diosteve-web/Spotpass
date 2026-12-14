import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  MapPin,
  Navigation,
  Ticket,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { prisma } from "@/lib/prisma";

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizer: { select: { name: true } },
      ticketTiers: { orderBy: { price: "asc" } },
    },
  });

  if (!event) {
    notFound();
  }

  const formattedDate = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(event.startsAt);

  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1040px] px-4 pb-16 pt-8 sm:px-6">
        <Link
          href="/explore"
          className="inline-flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-4 py-2 text-xs font-bold text-[#06301C] transition hover:bg-[#EEF5F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
        >
          <ArrowLeft size={14} />
          Back to Explore
        </Link>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="relative h-72 overflow-hidden rounded-3xl border border-[#E6EFE9] bg-gradient-to-br from-[#0B4329] via-[#12613A] to-[#B7DCC3] shadow-sm sm:h-96 dark:border-white/10">
              {event.coverImageUrl ? (
                <Image
                  src={event.coverImageUrl}
                  alt={event.title}
                  fill
                  unoptimized
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-white/80">
                  <CalendarDays size={56} strokeWidth={1.3} />
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#E6EFE9] bg-white p-6 shadow-[0_10px_30px_rgba(6,48,28,0.05)] dark:border-white/10 dark:bg-[#10251a]">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
                Hosted by {event.organizer?.name || "SpotPass Organizer"}
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white">
                {event.title}
              </h1>

              <div className="mt-4 flex flex-wrap gap-3 text-sm text-slate-600 dark:text-white/70">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#F7FAF8] px-3.5 py-1.5 dark:bg-white/5">
                  <CalendarDays size={15} className="text-[#0FA958]" />
                  {formattedDate}
                </span>
                <span className="inline-flex items-center gap-2 rounded-full bg-[#F7FAF8] px-3.5 py-1.5 dark:bg-white/5">
                  <MapPin size={15} className="text-[#0FA958]" />
                  {event.locationType === "VIRTUAL"
                    ? "Virtual event"
                    : event.location || "Venue to be announced"}
                </span>
              </div>

              {event.description && (
                <p className="mt-5 whitespace-pre-line text-sm leading-7 text-slate-600 dark:text-white/75">
                  {event.description}
                </p>
              )}

              {event.locationType === "IN_PERSON" && (
                <div className="mt-6 flex flex-wrap gap-3 border-t border-[#E8EFEA] pt-5 dark:border-white/10">
                  <Link
                    href={`/events/${event.id}/navigate`}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#06301C] px-5 text-sm font-bold text-white transition hover:bg-[#0A4429]"
                  >
                    <Navigation size={15} />
                    Get AI Directions
                  </Link>
                </div>
              )}
            </div>
          </div>

          <aside className="lg:col-span-5">
            <div className="rounded-3xl border border-[#E6EFE9] bg-white p-6 shadow-[0_10px_30px_rgba(6,48,28,0.06)] dark:border-white/10 dark:bg-[#10251a]">
              <div className="flex items-center gap-2">
                <Ticket size={18} className="text-[#0FA958]" />
                <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
                  Ticket Tiers
                </h2>
              </div>

              <div className="mt-4 space-y-3">
                {event.ticketTiers.length === 0 ? (
                  <p className="rounded-2xl bg-[#F7FAF8] p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-white/60">
                    Tickets will be announced soon.
                  </p>
                ) : (
                  event.ticketTiers.map((tier) => {
                    const price = Number(tier.price);
                    const remaining = Math.max(0, tier.quantity - tier.sold);
                    return (
                      <div
                        key={tier.id}
                        className="rounded-2xl border border-[#E8EFEA] bg-[#F7FAF8] p-4 dark:border-white/10 dark:bg-white/5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-base font-bold text-[#06301C] dark:text-white">
                              {tier.name}
                            </h3>
                            {tier.description && (
                              <p className="mt-1 text-xs text-slate-500 dark:text-white/60">
                                {tier.description}
                              </p>
                            )}
                          </div>
                          <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-extrabold text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]">
                            {price === 0 ? "Free" : formatNaira(price)}
                          </span>
                        </div>

                        {tier.perks.length > 0 && (
                          <ul className="mt-3 flex flex-wrap gap-1.5">
                            {tier.perks.map((perk) => (
                              <li
                                key={perk}
                                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#06301C] dark:bg-[#10251a] dark:text-white/80"
                              >
                                <Check size={11} className="text-[#0FA958]" />
                                {perk}
                              </li>
                            ))}
                          </ul>
                        )}

                        <p className="mt-3 text-[11px] font-medium text-slate-500 dark:text-white/50">
                          {remaining} of {tier.quantity} remaining
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
