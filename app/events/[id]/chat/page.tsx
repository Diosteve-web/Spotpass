import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import EventChatClient from "@/components/EventChatClient";
import Navbar from "@/components/Navbar";
import { prisma } from "@/lib/prisma";

export default async function EventChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [event, activeGroups] = await Promise.all([
    prisma.event.findUnique({
      where: { id },
      include: {
        messages: {
          where: { createdAt: { gte: since24h } },
          orderBy: { createdAt: "asc" },
          take: 100,
        },
      },
    }),
    prisma.event.findMany({
      where: { isPublic: true },
      orderBy: { startsAt: "asc" },
      take: 8,
      include: {
        _count: {
          select: {
            messages: { where: { createdAt: { gte: since24h } } },
          },
        },
      },
    }),
  ]);

  if (!event) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-6 sm:px-6">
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
          initialMessages={event.messages.map((m) => ({
            id: m.id,
            eventId: m.eventId,
            senderId: m.senderId,
            senderName: m.senderName,
            role: m.role,
            content: m.content,
            createdAt: m.createdAt.toISOString(),
          }))}
        />
      </main>
    </div>
  );
}
