import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Navbar from "@/components/Navbar";
import OrganizerPaymentsClient, {
  type TransferReviewItem,
} from "@/components/OrganizerPaymentsClient";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export default function OrganizerPaymentsPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6">
        <Suspense
          fallback={
            <div role="status" className="rounded-3xl border border-[#DCE8E0] bg-white p-8 text-sm dark:border-white/10 dark:bg-[#10251a]">
              Loading transfer requests...
            </div>
          }
        >
          <OrganizerPaymentsContent />
        </Suspense>
      </main>
    </div>
  );
}

async function OrganizerPaymentsContent() {
  await connection();
  const user = await getAuthenticatedAppUser();
  if (!user) redirect("/login?next=/organizer/dashboard/payments");

  const orders = await prisma.order.findMany({
    where: {
      paymentMethod: "BANK_TRANSFER",
      status: "AWAITING_VERIFICATION",
      event: { organizerId: user.id },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      reference: true,
      tierId: true,
      quantity: true,
      total: true,
      attendeeName: true,
      attendeeEmail: true,
      createdAt: true,
      event: { select: { id: true, title: true } },
    },
  });
  const tiers = await prisma.ticketTier.findMany({
    where: { id: { in: orders.flatMap((order) => (order.tierId ? [order.tierId] : [])) } },
    select: { id: true, name: true },
  });
  const tierNames = new Map(tiers.map((tier) => [tier.id, tier.name]));

  const requests: TransferReviewItem[] = orders.map((order) => ({
    id: order.id,
    reference: order.reference ?? "",
    quantity: order.quantity,
    amount: Number(order.total),
    attendeeName: order.attendeeName || "Guest",
    attendeeEmail: order.attendeeEmail || "",
    eventId: order.event.id,
    eventTitle: order.event.title,
    tierName: order.tierId ? tierNames.get(order.tierId) || "Ticket" : "Ticket",
    createdAt: order.createdAt.toISOString(),
  }));

  return <OrganizerPaymentsClient initialRequests={requests} />;
}
