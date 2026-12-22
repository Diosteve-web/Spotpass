import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowLeft, MessageCircle } from "lucide-react";
import EventDirectionsPageClient from "@/components/EventDirectionsPageClient";
import Navbar from "@/components/Navbar";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

function DirectionsLoading() {
  return (
    <div
      role="status"
      className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
    >
      Loading venue directions...
    </div>
  );
}

export default function EventDirectionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-8 sm:px-6">
        <div className="mb-6">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
            Get to the gate fast
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white">
            Event Location &amp; Shortest Route
          </h1>
        </div>
        <Suspense fallback={<DirectionsLoading />}>
          <EventDirectionsContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function EventDirectionsContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const user = await getAuthenticatedAppUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/events/${id}/directions`)}`);

  let event;
  try {
    event = await prisma.event.findUnique({
      where: { id, status: "PUBLISHED" },
      select: {
        id: true,
        organizerId: true,
        isPublic: true,
        title: true,
        venueName: true,
        address: true,
        location: true,
        latitude: true,
        longitude: true,
      },
    });
  } catch (error) {
    console.error("Directions could not be loaded.", error);
    return (
      <div
        role="alert"
        className="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm dark:border-red-400/20 dark:bg-[#10251a]"
      >
        <p className="text-base font-bold text-[#06301C] dark:text-white">
          Database is temporarily unreachable.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
          Your Neon database may be waking up or offline. Please refresh in a few seconds.
        </p>
      </div>
    );
  }

  if (!event) {
    notFound();
  }
  if (!event.isPublic && event.organizerId !== user.id) notFound();

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        <Link
          href={`/events/${event.id}`}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-4 text-xs font-bold text-[#06301C] transition hover:bg-[#EEF5F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
        >
          <ArrowLeft size={14} />
          Back to Event
        </Link>
        <Link
          href={`/events/${event.id}/chat`}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#E8F5E9] px-4 text-xs font-bold text-[#06301C] transition hover:bg-[#D5EED9]"
        >
          <MessageCircle size={14} />
          See Live Chat
        </Link>
      </div>

      <EventDirectionsPageClient
        eventId={event.id}
        eventTitle={event.title}
        venueName={event.venueName ?? ""}
        location={event.address || event.location || ""}
        latitude={event.latitude}
        longitude={event.longitude}
      />
    </>
  );
}
