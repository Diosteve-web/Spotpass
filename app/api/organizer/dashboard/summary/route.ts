import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to view your dashboard." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`organizer-dashboard:${user.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many dashboard refreshes. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const [events, recentOrders, withdrawn] = await Promise.all([
    prisma.event.findMany({
      where: { organizerId: user.id },
      select: {
        ticketTiers: { select: { sold: true } },
        orders: {
          where: { status: "PAID" },
          select: { total: true, serviceFee: true },
        },
      },
    }),
    prisma.order.findMany({
      where: { event: { organizerId: user.id }, status: "PAID" },
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { event: { select: { title: true } } },
    }),
    prisma.payout.aggregate({
      where: { organizerId: user.id, status: { not: "FAILED" } },
      _sum: { amount: true },
    }),
  ]);

  const totalRevenue = events.reduce(
    (total, event) =>
      total +
      event.orders.reduce(
        (sum, order) => sum + Number(order.total) - Number(order.serviceFee),
        0,
      ),
    0,
  );
  const ticketsSold = events.reduce(
    (total, event) => total + event.ticketTiers.reduce((sum, tier) => sum + tier.sold, 0),
    0,
  );

  return NextResponse.json({
    totalRevenue,
    ticketsSold,
    attendeesCount: ticketsSold,
    totalWithdrawn: Number(withdrawn._sum.amount ?? 0),
    alerts: recentOrders.map((order) => ({
      id: order.id,
      eventId: order.eventId,
      eventTitle: order.event.title,
      attendeeName: order.attendeeName || "Guest",
      amount: Number(order.total),
      organizerNetAmount: Number(order.total) - Number(order.serviceFee),
      paymentMethod: order.paymentMethod,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
    })),
  });
}
