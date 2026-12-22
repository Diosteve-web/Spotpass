import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function GET(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in with a ticket to view event chat." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`chat-read:${user.id}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many chat refreshes. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const eventId = new URL(request.url).searchParams.get("eventId")?.trim() ?? "";
  if (!eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId, status: "PUBLISHED" },
    select: { id: true, isPublic: true, organizerId: true },
  });
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  if (event.organizerId !== user.id) {
    if (!event.isPublic) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    const ticket = await prisma.ticket.findFirst({
      where: {
        status: { in: ["VALID", "USED"] },
        order: { is: { userId: user.id, eventId: event.id, status: "PAID" } },
      },
      select: { id: true },
    });
    if (!ticket) {
      return NextResponse.json({ error: "A paid ticket is required to view this event chat." }, { status: 403 });
    }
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

  const limit = await consumeRateLimit(`chat-message:${user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many messages. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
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
    select: { id: true, organizerId: true, status: true, isPublic: true },
  });

  if (!event || event.status !== "PUBLISHED") {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  if (!event.isPublic && event.organizerId !== user.id) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (event.organizerId !== user.id) {
    const ticket = await prisma.ticket.findFirst({
      where: {
        status: { in: ["VALID", "USED"] },
        order: { is: { userId: user.id, eventId: event.id, status: "PAID" } },
      },
      select: { id: true },
    });
    if (!ticket) {
      return NextResponse.json(
        { error: "A paid ticket is required to post in this event chat." },
        { status: 403 },
      );
    }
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

  return NextResponse.json({ message: serialized }, { status: 201 });
}
