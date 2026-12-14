import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import EventDirectionsClient from "@/components/EventDirectionsClient";
import Navbar from "@/components/Navbar";
import { prisma } from "@/lib/prisma";

export default async function EventNavigationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const event = await prisma.event.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      location: true,
      latitude: true,
      longitude: true,
    },
  });

  if (!event) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[860px] px-4 pb-16 pt-8 sm:px-6">
        <Link
          href={`/events/${event.id}`}
          className="inline-flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-4 py-2 text-xs font-bold text-[#06301C] transition hover:bg-[#EEF5F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
        >
          <ArrowLeft size={14} />
          Back to event
        </Link>

        <header className="mb-6 mt-5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
            AI Venue Directions
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white">
            {event.title}
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-white/65">
            <MapPin size={15} className="shrink-0 text-[#0FA958]" />
            <span>{event.location || "Venue to be announced"}</span>
          </p>
        </header>

        <EventDirectionsClient
          eventId={event.id}
          eventTitle={event.title}
          location={event.location ?? ""}
          latitude={event.latitude}
          longitude={event.longitude}
        />
      </main>
    </div>
  );
}
