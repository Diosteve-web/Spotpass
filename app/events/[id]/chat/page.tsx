import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import EventChatClient from "@/components/EventChatClient";
import Navbar from "@/components/Navbar";
import { getRecentCutoff } from "@/lib/get-recent-cutoff";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

function ChatLoading() {
  return (
    <div
      role="status"
      className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
    >
      Loading live event chat...
    </div>
  );
}

export default function EventChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-6 sm:px-6">
        <Suspense fallback={<ChatLoading />}>
          <EventChatContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function EventChatContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const since24h = getRecentCutoff(24);
  const currentUser = await getAuthenticatedAppUser();

  let event;
  let messages: Array<{
    id: string;
    eventId: string;
    senderId: string;
    senderName: string;
    role: "ORGANIZER" | "ATTENDEE" | "SYSTEM";
    content: string;
    createdAt: Date;
  }> = [];
  let activeGroups: Array<{
    id: string;
    title: string;
    location: string | null;
    coverImageUrl: string | null;
    _count: { messages: number };
  }> = [];

  try {
    event = await prisma.event.findUnique({
      where: { id, status: "PUBLISHED" },
    });
    if (event && currentUser) {
      let canViewChat = currentUser.id === event.organizerId;
      if (!canViewChat && event.isPublic) {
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
      if (!canViewChat) event = null;
    } else {
      event = null;
    }

    if (event) {
      messages = await prisma.message.findMany({
        where: { eventId: event.id, createdAt: { gte: since24h } },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
    }
    activeGroups = await prisma.event.findMany({
      where: { isPublic: true, status: "PUBLISHED" },
      orderBy: { startsAt: "asc" },
      take: 8,
      include: {
        _count: {
          select: {
            messages: { where: { createdAt: { gte: since24h } } },
          },
        },
      },
    });
  } catch (error) {
    console.error("Live chat could not be loaded.", error);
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

  return (
    <>
      <div className="mb-4">
        <Link
          href={`/events/${event.id}`}
          className="inline-flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-4 py-2 text-xs font-bold text-[#06301C] transition hover:bg-[#EEF5F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
        >
          <ArrowLeft size={14} />
          Back to event
        </Link>
      </div>

      <EventChatClient
        key={event.id}
        currentEvent={{
          id: event.id,
          title: event.title,
          location: event.location ?? "",
        }}
        groups={activeGroups.map((g) => ({
          id: g.id,
          title: g.title,
          location: g.location ?? "",
          coverImageUrl: g.coverImageUrl,
          messageCount: g._count.messages,
        }))}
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
    </>
  );
}
