import axios from "axios";
import { NextResponse } from "next/server";
import {
  calculateServiceFee,
  fulfillPaidOrder,
  generateOrderReference,
} from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

type InitializeBody = {
  eventId?: unknown;
  tierId?: unknown;
  quantity?: unknown;
  email?: unknown;
  name?: unknown;
  method?: unknown;
};

function getBankTransferDetails() {
  const bankName = process.env.BANK_TRANSFER_BANK_NAME?.trim();
  const accountName = process.env.BANK_TRANSFER_ACCOUNT_NAME?.trim();
  const accountNumber = process.env.BANK_TRANSFER_ACCOUNT_NUMBER?.trim();
  if (!bankName || !accountName || !/^\d{10}$/.test(accountNumber ?? "")) {
    return null;
  }
  return { bankName, accountName, accountNumber };
}

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to purchase tickets." },
      { status: 401 },
    );
  }

  const limit = await consumeRateLimit(`payment-initialize:${user.id}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: InitializeBody;
  try {
    body = (await request.json()) as InitializeBody;
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const tierId = typeof body.tierId === "string" ? body.tierId.trim() : "";
  const quantity = Number(body.quantity ?? 1);
  const email =
    typeof body.email === "string" && body.email.trim()
      ? body.email.trim()
      : user.email;
  const name =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : user.name || user.email.split("@")[0];
  const method = body.method === "BANK_TRANSFER" ? "BANK_TRANSFER" : "CARD";

  if (!eventId || !tierId || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return NextResponse.json(
      { error: "Invalid event, ticket tier, or quantity." },
      { status: 400 },
    );
  }

  const tier = await prisma.ticketTier.findFirst({
    where: { id: tierId, eventId },
    include: {
      event: {
        select: {
          id: true,
          title: true,
          organizerId: true,
          isPublic: true,
          serviceFeePayer: true,
          status: true,
          endsAt: true,
          organizer: { select: { name: true } },
        },
      },
    },
  });

  if (!tier) {
    return NextResponse.json(
      { error: "Ticket tier not found for this event." },
      { status: 404 },
    );
  }

  if (
    tier.event.status !== "PUBLISHED" ||
    (tier.event.endsAt && tier.event.endsAt <= new Date())
  ) {
    return NextResponse.json(
      { error: "Ticket sales are closed for this event." },
      { status: 409 },
    );
  }
  if (!tier.event.isPublic && tier.event.organizerId !== user.id) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (tier.sold + quantity > tier.quantity) {
    return NextResponse.json(
      { error: "Not enough tickets remaining for this tier." },
      { status: 400 },
    );
  }

  const unitPrice = Number(tier.price);
  const subtotal = unitPrice * quantity;
  const serviceFee = calculateServiceFee(subtotal, tier.event.serviceFeePayer);
  const totalAmount = subtotal + serviceFee;
  const reference = generateOrderReference();

  const bankDetails =
    method === "BANK_TRANSFER" && totalAmount > 0
      ? getBankTransferDetails()
      : null;
  if (method === "BANK_TRANSFER" && totalAmount > 0 && !bankDetails) {
    return NextResponse.json(
      {
        error:
          "Bank transfer is not configured. Add a verified bank name, account name, and 10-digit account number before enabling this option.",
      },
      { status: 503 },
    );
  }

  const paystackSecret =
    method === "CARD" && totalAmount > 0
      ? process.env.PAYSTACK_SECRET_KEY
      : undefined;
  if (method === "CARD" && totalAmount > 0 && !paystackSecret) {
    return NextResponse.json(
      {
        error:
          "Paystack is not configured yet (PAYSTACK_SECRET_KEY missing). Use Bank Transfer instead.",
      },
      { status: 503 },
    );
  }

  const order = await prisma.order.create({
    data: {
      userId: user.id,
      eventId: tier.event.id,
      tierId: tier.id,
      quantity,
      reference,
      total: totalAmount,
      serviceFee,
      paymentMethod: method,
      status: "PENDING",
      attendeeName: name,
      attendeeEmail: email,
    },
  });

  // Free RSVP tickets are fulfilled immediately without gateway redirect.
  if (totalAmount === 0) {
    const fulfilled = await fulfillPaidOrder(reference);
    return NextResponse.json({
      free: true,
      reference,
      orderId: order.id,
      tickets: fulfilled?.tickets ?? [],
    });
  }

  if (method === "BANK_TRANSFER" && totalAmount > 0 && bankDetails) {
    return NextResponse.json({
      method: "BANK_TRANSFER",
      reference,
      orderId: order.id,
      amount: totalAmount,
      serviceFee,
      bankDetails,
    });
  }

  if (!paystackSecret) {
    return NextResponse.json({ error: "Payment provider is unavailable." }, { status: 503 });
  }

  const appUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    new URL(request.url).origin;

  try {
    const normalizedAppUrl = /^https?:\/\//i.test(appUrl)
      ? appUrl
      : `https://${appUrl}`;
    const appOrigin = new URL(normalizedAppUrl).origin;
    const callback = new URL("/payment/callback", appOrigin);
    callback.searchParams.set("reference", reference);
    callback.searchParams.set("eventId", eventId);
    const paystackRes = await axios.post<{
      status: boolean;
      data?: { authorization_url: string; access_code: string; reference: string };
    }>(
      "https://api.paystack.co/transaction/initialize",
      {
        email,
        amount: Math.round(totalAmount * 100),
        reference,
        callback_url: callback.toString(),
        metadata: {
          orderId: order.id,
          eventId,
          tierId,
          quantity,
          attendeeName: name,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          "Content-Type": "application/json",
        },
        timeout: 10000,
      },
    );

    if (
      !paystackRes.data.status ||
      !paystackRes.data.data?.authorization_url ||
      paystackRes.data.data.reference !== reference
    ) {
      await prisma.order.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { status: "FAILED" },
      });
      return NextResponse.json(
        { error: "Paystack could not initialize checkout." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      method: "CARD",
      reference,
      orderId: order.id,
      authorization_url: paystackRes.data.data.authorization_url,
    });
  } catch (error) {
    console.error("Paystack initialization failed.", error);
    await prisma.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "FAILED" },
    });
    return NextResponse.json(
      { error: "Could not reach Paystack right now. Try Bank Transfer." },
      { status: 502 },
    );
  }
}
