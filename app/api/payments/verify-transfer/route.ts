import { NextResponse } from "next/server";
import { fulfillPaidOrder } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to review transfers." }, { status: 401 });
  }

  let body: { reference?: unknown };
  try {
    body = (await request.json()) as { reference?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reference = typeof body.reference === "string" ? body.reference.trim() : "";
  if (!reference) {
    return NextResponse.json({ error: "Order reference is required." }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { reference },
    select: {
      id: true,
      status: true,
      paymentMethod: true,
      event: { select: { organizerId: true } },
    },
  });

  if (!order || order.event.organizerId !== user.id) {
    return NextResponse.json({ error: "Transfer request not found." }, { status: 404 });
  }
  if (order.paymentMethod !== "BANK_TRANSFER") {
    return NextResponse.json({ error: "This is not a bank transfer order." }, { status: 400 });
  }
  if (order.status === "PAID") {
    return NextResponse.json({ status: "PAID" });
  }
  if (order.status !== "AWAITING_VERIFICATION") {
    return NextResponse.json(
      { error: "The attendee has not submitted this transfer for review." },
      { status: 409 },
    );
  }

  try {
    const fulfilled = await fulfillPaidOrder(reference);
    if (!fulfilled) {
      return NextResponse.json({ error: "Transfer request not found." }, { status: 404 });
    }
    return NextResponse.json({ status: "PAID", ticketCount: fulfilled.tickets.length });
  } catch (error) {
    console.error("Organizer transfer verification failed.", error);
    return NextResponse.json(
      { error: "Could not approve this transfer. Check ticket availability and try again." },
      { status: 409 },
    );
  }
}
