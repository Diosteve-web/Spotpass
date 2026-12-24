import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import OrganizerDashboardClient from "@/components/OrganizerDashboardClient";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
          Organizer Studio
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white">
          My events
        </h1>
      </div>
      <div
        role="status"
        className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
      >
        Loading your events and payment alerts...
      </div>
    </div>
  );
}

export default function OrganizerDashboardPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-8 sm:px-6">
        <Suspense fallback={<DashboardLoading />}>
          <OrganizerDashboardContent />
        </Suspense>
      </main>
    </div>
  );
}

async function OrganizerDashboardContent() {
  await connection();

  let user;
  try {
    user = await getAuthenticatedAppUser();
  } catch (error) {
    console.error("Dashboard auth/DB lookup failed.", error);
    return (
      <div
        role="alert"
        className="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm dark:border-red-400/20 dark:bg-[#10251a]"
      >
        <p className="text-base font-bold text-[#06301C] dark:text-white">
          Database is temporarily unreachable.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
          Your Neon database may be waking up or offline. Please refresh in a few seconds.
        </p>
      </div>
    );
  }

  if (!user) {
    redirect("/login?next=/organizer/dashboard");
  }

  let events;
  let recentOrders;
  let withdrawnAgg;
  let pendingAgg;
  let pendingPayout;
  let payoutAccount;
  try {
    [events, recentOrders, withdrawnAgg, pendingAgg, pendingPayout, payoutAccount] = await Promise.all([
      prisma.event.findMany({
        where: { organizerId: user.id },
        orderBy: { startsAt: "asc" },
        include: {
          ticketTiers: { where: { price: { gt: 0 } }, select: { sold: true } },
          orders: {
            where: { status: "PAID" },
            select: { total: true, serviceFee: true },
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
        where: { organizerId: user.id, status: "PAID" },
        _sum: { amount: true },
      }),
      prisma.payout.aggregate({
        where: { organizerId: user.id, status: { in: ["PENDING", "PROCESSING"] } },
        _sum: { amount: true },
      }),
      prisma.payout.findFirst({
        where: { organizerId: user.id, status: { in: ["PENDING", "PROCESSING"] } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.payoutAccount.findUnique({ where: { organizerId: user.id } }),
    ]);
  } catch (error) {
    console.error("Dashboard data could not be loaded.", error);
    return (
      <div
        role="alert"
        className="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm dark:border-red-400/20 dark:bg-[#10251a]"
      >
        <p className="text-base font-bold text-[#06301C] dark:text-white">
          Database is temporarily unreachable.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
          Your Neon database may be waking up or offline. Please refresh in a few seconds.
        </p>
      </div>
    );
  }

  const mappedEvents = events.map((ev) => {
    const revenue = ev.orders.reduce(
      (sum, o) => sum + Number(o.total) - Number(o.serviceFee),
      0,
    );
    const ticketsSold = ev.ticketTiers.reduce((sum, t) => sum + t.sold, 0);
    return {
      id: ev.id,
      title: ev.title,
      location: ev.location ?? "",
      startsAt: ev.startsAt.toISOString(),
      ticketsSold,
      revenue,
      hasPaidTickets: ev.ticketTiers.length > 0,
    };
  });

  const totalRevenue = mappedEvents.reduce((sum, e) => sum + e.revenue, 0);
  const ticketsSold = mappedEvents.reduce((sum, e) => sum + e.ticketsSold, 0);

  return (
    <OrganizerDashboardClient
      organizerId={user.id}
      events={mappedEvents}
      initialAlerts={recentOrders.map((o) => ({
        id: o.id,
        eventId: o.eventId,
        eventTitle: o.event.title,
        attendeeName: o.attendeeName || "Guest",
        amount: Number(o.total),
        organizerNetAmount: Number(o.total) - Number(o.serviceFee),
        paymentMethod: o.paymentMethod,
        paymentChannel: o.paymentChannel,
        status: o.status,
        createdAt: o.createdAt.toISOString(),
      }))}
      initialPayoutAccount={payoutAccount ? {
        bankCode: payoutAccount.bankCode,
        bankName: payoutAccount.bankName,
        accountName: payoutAccount.accountName,
        accountNumberMasked: `${"•".repeat(Math.max(0, payoutAccount.accountNumber.length - 4))}${payoutAccount.accountNumber.slice(-4)}`,
        verifiedAt: payoutAccount.verifiedAt.toISOString(),
      } : null}
      initialPendingPayout={pendingPayout ? {
        id: pendingPayout.id,
        amount: Number(pendingPayout.amount),
        status: pendingPayout.status as "PENDING" | "PROCESSING",
        createdAt: pendingPayout.createdAt.toISOString(),
        bankName: pendingPayout.bankName,
        accountNumberMasked: `${"•".repeat(Math.max(0, pendingPayout.accountNumber.length - 4))}${pendingPayout.accountNumber.slice(-4)}`,
      } : null}
      stats={{
        eventsHosted: mappedEvents.length,
        totalRevenue,
        ticketsSold,
        attendeesCount: ticketsSold,
        totalWithdrawn: Number(withdrawnAgg._sum.amount ?? 0),
        pendingClearance: Number(pendingAgg._sum.amount ?? 0),
      }}
    />
  );
}
