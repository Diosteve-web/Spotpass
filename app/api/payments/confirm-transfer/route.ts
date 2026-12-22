import { NextResponse } from "next/server";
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
    select: { id: true, userId: true, paymentMethod: true, status: true },
  });

  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (existing.paymentMethod !== "BANK_TRANSFER") {
    return NextResponse.json(
      { error: "This order was not created for bank transfer." },
      { status: 400 },
    );
  }

  if (existing.status === "PAID") {
    const tickets = await prisma.ticket.findMany({
      where: { orderId: existing.id },
      select: { id: true, code: true, status: true },
    });
    return NextResponse.json({ status: "PAID", tickets });
  }

  if (existing.status === "AWAITING_VERIFICATION") {
    return NextResponse.json({ status: "AWAITING_VERIFICATION" });
  }

  if (existing.status !== "PENDING") {
    return NextResponse.json(
      { error: "This order cannot be submitted for transfer verification." },
      { status: 409 },
    );
  }

  const updated = await prisma.order.updateMany({
    where: { id: existing.id, status: "PENDING" },
    data: { status: "AWAITING_VERIFICATION" },
  });
  if (updated.count !== 1) {
    return NextResponse.json(
      { error: "Order status changed. Refresh and check your ticket." },
      { status: 409 },
    );
  }

  return NextResponse.json({
    status: "AWAITING_VERIFICATION",
    reference,
  });
}
