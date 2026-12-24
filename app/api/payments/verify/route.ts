import axios from "axios";
import { NextResponse } from "next/server";
import { fulfillPaidOrder } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function GET(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to verify your payment." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`payment-verify:${user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payment checks. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const reference = new URL(request.url).searchParams.get("reference")?.trim() ?? "";
  if (!reference) {
    return NextResponse.json({ error: "Reference is required." }, { status: 400 });
  }

  const existing = await prisma.order.findUnique({
    where: { reference },
    select: {
      id: true,
      userId: true,
      status: true,
      total: true,
      paymentMethod: true,
      tickets: { select: { id: true, code: true, status: true } },
    },
  });

  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (existing.status === "PAID") {
    return NextResponse.json({
      status: "PAID",
      alreadyPaid: true,
      tickets: existing.tickets,
    });
  }
  if (existing.paymentMethod !== "CARD") {
    return NextResponse.json({ status: existing.status, tickets: [] });
  }

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ status: existing.status, tickets: [] });
  }

  try {
    const res = await axios.get<{
      status: boolean;
      data?: {
        status?: string;
        reference?: string;
        amount?: number;
        currency?: string;
        channel?: string;
      };
    }>(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      timeout: 10000,
    });

    const transaction = res.data.data;
    if (
      res.data.status &&
      transaction?.status === "success" &&
      transaction.reference === reference &&
      transaction.currency === "NGN" &&
      transaction.amount === Math.round(Number(existing.total) * 100)
    ) {
      const paymentChannel =
        typeof transaction.channel === "string" && /^[a-z_]{2,32}$/.test(transaction.channel)
          ? transaction.channel
          : undefined;
      const fulfilled = await fulfillPaidOrder(reference, paymentChannel);
      return NextResponse.json({
        status: "PAID",
        tickets: fulfilled?.tickets ?? [],
      });
    }
  } catch (error) {
    console.error("Paystack verify failed.", error);
  }

  return NextResponse.json({ status: existing.status, tickets: existing.tickets });
}
