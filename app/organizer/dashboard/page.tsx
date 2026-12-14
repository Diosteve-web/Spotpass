import { redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import OrganizerDashboardClient from "@/components/OrganizerDashboardClient";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export default async function OrganizerDashboardPage() {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    redirect("/login?next=/organizer/dashboard");
  }

  const [events, recentOrders, withdrawnAgg] = await Promise.all([
    prisma.event.findMany({
      where: { organizerId: user.id },
      orderBy: { startsAt: "asc" },
      include: {
        ticketTiers: { select: { sold: true } },
        orders: {
          where: { status: "PAID" },
          select: { total: true, quantity: true },
        },
      },
    }),
    prisma.order.findMany({
      where: { event: { organizerId: user.id }, status: "PAID" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { event: { select: { title: true } } },
    }),
    prisma.payout.aggregate({
      where: { organizerId: user.id, status: { not: "FAILED" } },
      _sum: { amount: true },
    }),
  ]);

  const mappedEvents = events.map((ev) => {
    const revenue = ev.orders.reduce((sum, o) => sum + Number(o.total), 0);
    const ticketsSold = ev.ticketTiers.reduce((sum, t) => sum + t.sold, 0);
    return {
      id: ev.id,
      title: ev.title,
      location: ev.location ?? "",
      startsAt: ev.startsAt.toISOString(),
      ticketsSold,
      revenue,
    };
  });

  const totalRevenue = mappedEvents.reduce((sum, e) => sum + e.revenue, 0);
  const ticketsSold = mappedEvents.reduce((sum, e) => sum + e.ticketsSold, 0);

  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-8 sm:px-6">
        <OrganizerDashboardClient
          organizerId={user.id}
          events={mappedEvents}
          initialAlerts={recentOrders.map((o) => ({
            id: o.id,
            eventId: o.eventId,
            eventTitle: o.event.title,
            attendeeName: o.attendeeName || "Guest",
            amount: Number(o.total),
            paymentMethod: o.paymentMethod,
            status: o.status,
            createdAt: o.createdAt.toISOString(),
          }))}
          stats={{
            eventsHosted: mappedEvents.length,
            totalRevenue,
            ticketsSold,
            attendeesCount: ticketsSold,
            totalWithdrawn: Number(withdrawnAgg._sum.amount ?? 0),
          }}
        />
      </main>
    </div>
  );
}
