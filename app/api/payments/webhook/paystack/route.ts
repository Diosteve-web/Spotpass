import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { fulfillPaidOrder } from "@/lib/payments";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ error: "Paystack not configured." }, { status: 503 });
  }

  const signature = request.headers.get("x-paystack-signature") ?? "";
  const rawBody = await request.text();

  const expectedHash = createHmac("sha512", secret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expectedHash, "utf8");

  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return NextResponse.json({ error: "Invalid Paystack signature." }, { status: 401 });
  }

  let payload: {
    event?: string;
    data?: {
      reference?: unknown;
      amount?: unknown;
      currency?: unknown;
      channel?: unknown;
    };
  };
  try {
    payload = JSON.parse(rawBody) as {
      event?: string;
      data?: {
        reference?: unknown;
        amount?: unknown;
        currency?: unknown;
        channel?: unknown;
      };
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (
    payload.event === "charge.success" &&
    typeof payload.data?.reference === "string" &&
    payload.data.reference.length > 0
  ) {
    try {
      const order = await prisma.order.findUnique({
        where: { reference: payload.data.reference },
        select: { total: true, paymentMethod: true },
      });
      if (
        !order ||
        order.paymentMethod !== "CARD" ||
        payload.data.currency !== "NGN" ||
        payload.data.amount !== Math.round(Number(order.total) * 100)
      ) {
        console.error("Paystack webhook did not match an eligible order.");
        return NextResponse.json({ error: "Payment does not match an order." }, { status: 400 });
      }
      const paymentChannel =
        typeof payload.data.channel === "string" && /^[a-z_]{2,32}$/.test(payload.data.channel)
          ? payload.data.channel
          : undefined;
      await fulfillPaidOrder(payload.data.reference, paymentChannel);
    } catch (error) {
      console.error("Paystack webhook fulfillment failed.", error);
      return NextResponse.json(
        { error: "Could not fulfill this payment yet." },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ received: true });
}
