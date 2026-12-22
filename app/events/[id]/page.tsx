import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import EventDetailClient from "@/components/EventDetailClient";
import Navbar from "@/components/Navbar";
import { getRecentCutoff } from "@/lib/get-recent-cutoff";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

function getPricingBadge(prices: number[]) {
  if (prices.length === 0) return "Tickets soon";
  if (prices.every((p) => p === 0)) return "Free";
  if (prices.every((p) => p > 0)) return "Paid";
  return "Free / Mixed";
}

function EventDetailLoading() {
  return (
    <div
      role="status"
      className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
    >
      Loading event details...
    </div>
  );
}

export default function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-6 sm:px-6">
        <div className="mb-5">
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-4 py-2 text-xs font-bold text-[#06301C] transition hover:bg-[#EEF5F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
          >
            <ArrowLeft size={14} />
            Back to Explore
          </Link>
        </div>

        <Suspense fallback={<EventDetailLoading />}>
          <EventDetailContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function EventDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const since24h = getRecentCutoff(24);

  let currentUser = null;
  let event;
  let canViewChat = false;
  let messages: Array<{
    id: string;
    eventId: string;
    senderId: string;
    senderName: string;
    role: "ORGANIZER" | "ATTENDEE" | "SYSTEM";
    content: string;
    createdAt: Date;
  }> = [];
  try {
    currentUser = await getAuthenticatedAppUser();
    event = await prisma.event.findUnique({
      where: { id, status: "PUBLISHED" },
      include: {
        organizer: { select: { name: true } },
        ticketTiers: { orderBy: { price: "asc" } },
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
    if (event && !event.isPublic) {
      if (currentUser?.id !== event.organizerId) event = null;
    }
    if (event && currentUser) {
      canViewChat = currentUser.id === event.organizerId;
      if (!canViewChat) {
        const ticket = await prisma.ticket.findFirst({
          where: {
            status: { in: ["VALID", "USED"] },
            order: {
              is: {
                userId: currentUser.id,
                eventId: event.id,
                status: "PAID",
              },
            },
          },
          select: { id: true },
        });
        canViewChat = Boolean(ticket);
      }
      if (canViewChat) {
        messages = await prisma.message.findMany({
          where: { eventId: event.id, createdAt: { gte: since24h } },
          orderBy: { createdAt: "desc" },
          take: 40,
        });
      }
    }
  } catch (error) {
    console.error("Event detail could not be loaded.", error);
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

  const prices = event.ticketTiers.map((t) => Number(t.price));
  const attendeeCount = event.orders.reduce(
    (sum, o) => sum + o._count.tickets,
    0,
  );

  return (
    <EventDetailClient
      key={event.id}
      event={{
        id: event.id,
        title: event.title,
        description: event.description,
        location: event.location ?? "",
        city: event.city,
        locationType: event.locationType,
        coverImageUrl: event.coverImageUrl,
        startsAt: event.startsAt.toISOString(),
        latitude: event.latitude,
        longitude: event.longitude,
        organizerName: event.organizer?.name || "SpotPass Organizer",
        attendeeCount,
        pricingBadge: getPricingBadge(prices),
      }}
      tiers={event.ticketTiers.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        perks: t.perks,
        price: Number(t.price),
        quantity: t.quantity,
        sold: t.sold,
      }))}
      canViewChat={canViewChat}
      initialMessages={messages.slice().reverse().map((m) => ({
        id: m.id,
        eventId: m.eventId,
        senderId: m.senderId,
        senderName: m.senderName,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      }))}
    />
  );
}
