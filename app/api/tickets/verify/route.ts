import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in as the event organizer to scan tickets." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`ticket-scan:${user.id}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many scans. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: { code?: unknown };
  try {
    body = (await request.json()) as { code?: unknown };
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^SP-[A-F0-9]{10}$/.test(code)) {
    return NextResponse.json({ error: "Enter a valid Spotpass ticket code." }, { status: 400 });
  }

  const ticket = await prisma.ticket.findUnique({
    where: { code },
    select: {
      id: true,
      status: true,
      usedAt: true,
      order: {
        select: {
          attendeeName: true,
          event: { select: { title: true, organizerId: true } },
        },
      },
      tier: { select: { name: true } },
    },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket code was not found." }, { status: 404 });
  }
  if (ticket.order.event.organizerId !== user.id) {
    return NextResponse.json({ error: "This ticket belongs to another organizer." }, { status: 403 });
  }
  if (ticket.status !== "VALID") {
    return NextResponse.json(
      {
        error: ticket.status === "USED" ? "This ticket has already been used." : "This ticket is not valid.",
        ticket: {
          status: ticket.status,
          usedAt: ticket.usedAt?.toISOString() ?? null,
        },
      },
      { status: 409 },
    );
  }

  const updated = await prisma.ticket.updateMany({
    where: { id: ticket.id, status: "VALID" },
    data: { status: "USED", usedAt: new Date() },
  });
  if (updated.count !== 1) {
    return NextResponse.json({ error: "This ticket was just checked in on another device." }, { status: 409 });
  }

  return NextResponse.json({
    valid: true,
    ticket: {
      status: "USED",
      attendeeName: ticket.order.attendeeName || "Guest",
      eventTitle: ticket.order.event.title,
      tierName: ticket.tier.name,
    },
  });
}
