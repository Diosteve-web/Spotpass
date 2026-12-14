import axios from "axios";
import { NextResponse } from "next/server";
import { fulfillPaidOrder } from "@/lib/payments";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const reference = new URL(request.url).searchParams.get("reference")?.trim() ?? "";
  if (!reference) {
    return NextResponse.json({ error: "Reference is required." }, { status: 400 });
  }

  const existing = await prisma.order.findUnique({
    where: { reference },
    include: { tickets: { select: { id: true, code: true, status: true } } },
  });

  if (!existing) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (existing.status === "PAID" && existing.tickets.length > 0) {
    return NextResponse.json({ status: "PAID", tickets: existing.tickets });
  }

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ status: existing.status, tickets: existing.tickets });
  }

  try {
    const res = await axios.get<{
      status: boolean;
      data?: { status?: string };
    }>(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      timeout: 10000,
    });

    if (res.data.status && res.data.data?.status === "success") {
      const fulfilled = await fulfillPaidOrder(reference);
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
