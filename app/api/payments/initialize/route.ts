import axios from "axios";
import { NextResponse } from "next/server";
import {
  calculateServiceFee,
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
};

function getErrorCode(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  return typeof error.code === "string" ? error.code : undefined;
}

async function markOrderFailed(orderId: string | undefined) {
  if (!orderId) return;

  try {
    await prisma.order.updateMany({
      where: { id: orderId, status: "PENDING" },
      data: { status: "FAILED" },
    });
  } catch (error) {
    console.error("Could not mark failed Paystack order.", error);
  }
}

export async function POST(request: Request) {
  let orderId: string | undefined;

  try {
    const paystackSecret = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!paystackSecret) {
      return NextResponse.json(
        { error: "Paystack is not configured (PAYSTACK_SECRET_KEY is missing)." },
        { status: 503 },
      );
    }

    const isLiveKey = paystackSecret.startsWith("sk_live_");
    const isTestKey = paystackSecret.startsWith("sk_test_");
    if (!isLiveKey && !isTestKey) {
      return NextResponse.json(
        { error: "PAYSTACK_SECRET_KEY must be a Paystack sk_test_ or sk_live_ secret key." },
        { status: 503 },
      );
    }
    console.info("Paystack secret key mode:", paystackSecret.slice(0, 8));

    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!configuredAppUrl) {
      return NextResponse.json(
        { error: "NEXT_PUBLIC_APP_URL is not configured." },
        { status: 503 },
      );
    }

    let appOrigin: string;
    try {
      if (/\s/.test(configuredAppUrl)) throw new Error("URL contains whitespace.");
      const parsedAppUrl = new URL(configuredAppUrl);
      if (
        !["http:", "https:"].includes(parsedAppUrl.protocol) ||
        parsedAppUrl.username ||
        parsedAppUrl.password
      ) {
        throw new Error("URL must be an HTTP(S) origin.");
      }
      appOrigin = parsedAppUrl.origin;
    } catch {
      return NextResponse.json(
        { error: "NEXT_PUBLIC_APP_URL must be a valid site URL, such as https://your-site.vercel.app." },
        { status: 503 },
      );
    }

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
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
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
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : user.name || user.email.split("@")[0];

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid email address for your ticket." },
        { status: 400 },
      );
    }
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
    if (Number(tier.price) <= 0) {
      return NextResponse.json(
        { error: "Only paid ticket tiers can be checked out." },
        { status: 400 },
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

    const subtotal = Number(tier.price) * quantity;
    const serviceFee = calculateServiceFee(subtotal, tier.event.serviceFeePayer);
    const totalAmount = subtotal + serviceFee;
    const amountKobo = Math.round(totalAmount * 100);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
      return NextResponse.json(
        { error: "Ticket amount is invalid for Paystack checkout." },
        { status: 400 },
      );
    }

    const reference = generateOrderReference();
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        eventId: tier.event.id,
        tierId: tier.id,
        quantity,
        reference,
        total: totalAmount,
        serviceFee,
        paymentMethod: "CARD",
        status: "PENDING",
        attendeeName: name,
        attendeeEmail: email,
      },
    });
    orderId = order.id;

    const callback = new URL("/payment/callback", appOrigin);
    callback.searchParams.set("reference", reference);
    callback.searchParams.set("eventId", eventId);

    let paystackRes;
    try {
      paystackRes = await axios.post<{
        status: boolean;
        data?: { authorization_url?: string; access_code?: string; reference?: string };
      }>(
        "https://api.paystack.co/transaction/initialize",
        {
          email,
          amount: amountKobo,
          currency: "NGN",
          channels: ["card", "bank", "bank_transfer", "ussd"],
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
          timeout: 10_000,
        },
      );
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error(
          "Paystack upstream initialization error.",
          error.response?.data || error.message,
        );
        await markOrderFailed(order.id);
        return NextResponse.json(
          { error: "Paystack could not initialize checkout. Check payment configuration and try again." },
          { status: 502 },
        );
      }
      throw error;
    }

    if (
      !paystackRes.data.status ||
      !paystackRes.data.data?.authorization_url ||
      !paystackRes.data.data.access_code ||
      paystackRes.data.data.reference !== reference
    ) {
      console.error("Paystack returned an invalid initialization response.");
      await markOrderFailed(order.id);
      return NextResponse.json(
        { error: "Paystack could not initialize checkout." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      method: "CARD",
      reference,
      orderId: order.id,
      access_code: paystackRes.data.data.access_code,
    });
  } catch (error) {
    await markOrderFailed(orderId);
    const code = getErrorCode(error);

    if (code?.startsWith("P")) {
      console.error("Prisma error during Paystack initialization.", error);
      return NextResponse.json(
        {
          error:
            code === "P2002"
              ? "Could not create a unique payment reference. Please retry."
              : "Database is temporarily unavailable. Please try again.",
        },
        { status: code === "P2002" ? 409 : 503 },
      );
    }

    console.error("Unexpected Paystack initialization error.", error);
    return NextResponse.json(
      { error: "Could not start checkout right now. Please try again." },
      { status: 500 },
    );
  }
}
