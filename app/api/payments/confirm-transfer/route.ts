import { NextResponse } from "next/server";
import { fulfillPaidOrder } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to confirm your transfer." },
      { status: 401 },
    );
  }

  let body: { reference?: unknown };
  try {
    body = (await request.json()) as { reference?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reference =
    typeof body.reference === "string" ? body.reference.trim() : "";
  if (!reference) {
    return NextResponse.json({ error: "Order reference is required." }, { status: 400 });
  }

  const existing = await prisma.order.findUnique({
    where: { reference },
    select: { id: true, userId: true },
  });

  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  // Confirm transfer, issue QR tickets, and broadcast live payment alert to organizer.
  const order = await fulfillPaidOrder(reference);
  if (!order) {
    return NextResponse.json({ error: "Could not confirm transfer." }, { status: 500 });
  }

  return NextResponse.json({
    confirmed: true,
    reference,
    tickets: order.tickets,
  });
}
