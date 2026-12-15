import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowLeft, CalendarDays } from "lucide-react";
import CheckoutClient from "@/components/CheckoutClient";
import Navbar from "@/components/Navbar";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

function CheckoutLoading() {
  return (
    <div
      role="status"
      className="rounded-3xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60"
    >
      Loading ticket checkout...
    </div>
  );
}

export default function EventCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tierId?: string; qty?: string; reference?: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#F7FAF8] bg-[radial-gradient(ellipse_at_top,#DDF3E4_0%,#F4FAF6_35%,#F7FAF8_100%)] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-[1140px] px-4 pb-16 pt-6 sm:px-6">
        <Suspense fallback={<CheckoutLoading />}>
          <CheckoutContent params={params} searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function CheckoutContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tierId?: string; qty?: string; reference?: string }>;
}) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  let currentUser = null;
  let event;
  try {
    currentUser = await getAuthenticatedAppUser();
    event = await prisma.event.findUnique({
      where: { id },
      include: {
        organizer: { select: { name: true } },
        ticketTiers: { orderBy: { price: "asc" } },
        orders: {
          where: { status: "PAID" },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            reference: true,
            attendeeName: true,
            total: true,
            paymentMethod: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });
  } catch (error) {
    console.error("Checkout could not be loaded.", error);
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

  if (!event) {
    notFound();
  }

  const formattedDate = new Intl.DateTimeFormat("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Lagos",
  }).format(event.startsAt);

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href={`/events/${event.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0FA958] hover:underline"
          >
            <ArrowLeft size={13} />
            Back to event
          </Link>
          <p className="mt-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
            Event Checkout
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#06301C] dark:text-white sm:text-3xl">
            Choose Ticket Type &amp; Pay
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-white/60">
            Pick your ticket preference and pay via Bank Transfer or Card.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-[#06301C] p-3 text-white shadow-sm">
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#0D4429]">
            {event.coverImageUrl ? (
              <Image
                src={event.coverImageUrl}
                alt={event.title}
                fill
                unoptimized
                className="object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-white/70">
                <CalendarDays size={18} />
              </div>
            )}
          </div>
          <div className="min-w-0 pr-2">
            <p className="truncate text-xs font-extrabold">{event.title}</p>
            <p className="truncate text-[11px] text-white/70">
              {formattedDate} · {event.location || "Venue TBA"}
            </p>
          </div>
        </div>
      </div>

      <CheckoutClient
        event={{
          id: event.id,
          title: event.title,
          organizerName: event.organizer?.name || "Organizer",
          serviceFeePayer: event.serviceFeePayer,
        }}
        tiers={event.ticketTiers.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
          perks: t.perks,
          price: Number(t.price),
          quantity: t.quantity,
          sold: t.sold,
        }))}
        initialTierId={query.tierId}
        initialQty={query.qty ? Number(query.qty) || 1 : 1}
        initialReference={query.reference}
        initialAlerts={event.orders.map((o) => ({
          id: o.id,
          reference: o.reference,
          attendeeName: o.attendeeName || "Guest",
          amount: Number(o.total),
          paymentMethod: o.paymentMethod,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
        }))}
        userEmail={currentUser?.email ?? ""}
        userName={currentUser?.name ?? ""}
      />
    </>
  );
}
