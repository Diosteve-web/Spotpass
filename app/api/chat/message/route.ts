import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { broadcastRealtime } from "@/lib/realtime";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function GET(request: Request) {
  const eventId = new URL(request.url).searchParams.get("eventId")?.trim() ?? "";
  if (!eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const messages = await prisma.message.findMany({
    where: {
      eventId,
      createdAt: { gte: since24h },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      eventId: true,
      senderId: true,
      senderName: true,
      role: true,
      content: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    messages: messages.reverse().map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to send chat messages." },
      { status: 401 },
    );
  }

  let body: { eventId?: unknown; content?: unknown };
  try {
    body = (await request.json()) as { eventId?: unknown; content?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";

  if (!eventId || content.length < 1 || content.length > 1000) {
    return NextResponse.json(
      { error: "Message must be between 1 and 1,000 characters." },
      { status: 400 },
    );
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, organizerId: true },
  });

  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const role = event.organizerId === user.id ? "ORGANIZER" : "ATTENDEE";
  const senderName = user.name || user.email.split("@")[0];

  const message = await prisma.message.create({
    data: {
      eventId: event.id,
      senderId: user.id,
      senderName,
      role,
      content,
    },
    select: {
      id: true,
      eventId: true,
      senderId: true,
      senderName: true,
      role: true,
      content: true,
      createdAt: true,
    },
  });

  const serialized = {
    ...message,
    createdAt: message.createdAt.toISOString(),
  };

  await broadcastRealtime(`event-chat-${event.id}`, "message", serialized);

  return NextResponse.json({ message: serialized }, { status: 201 });
}
