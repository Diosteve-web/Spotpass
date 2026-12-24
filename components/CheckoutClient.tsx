"use client";

import axios from "axios";
import Image from "next/image";
import Paystack from "@paystack/inline-js";
import { AlertCircle, CheckCircle2, CreditCard, LoaderCircle, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { getDisplayErrorMessage } from "@/lib/error-message";
import { generateTicketQrDataUrl } from "@/lib/qrGenerator";
import type { EventTierItem } from "@/components/EventDetailClient";

type CheckoutClientProps = {
  event: {
    id: string;
    title: string;
    organizerName: string;
    serviceFeePayer: "BUYER" | "ORGANIZER";
  };
  tiers: EventTierItem[];
  initialTierId?: string;
  initialQty?: number;
  initialReference?: string;
  paystackEnabled: boolean;
  userEmail?: string;
  userName?: string;
};

type IssuedTicket = { id: string; code: string; status: string };

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(value)}`;
}

export default function CheckoutClient({
  event,
  tiers,
  initialTierId,
  initialQty = 1,
  initialReference,
  paystackEnabled,
  userEmail = "",
  userName = "",
}: CheckoutClientProps) {
  const nameParts = userName.trim().split(/\s+/);
  const [selectedTierId, setSelectedTierId] = useState(
    tiers.some((tier) => tier.id === initialTierId) ? initialTierId! : (tiers[0]?.id ?? ""),
  );
  const [quantity, setQuantity] = useState(Math.min(20, Math.max(1, initialQty)));
  const [email, setEmail] = useState(userEmail);
  const [firstName, setFirstName] = useState(nameParts[0] ?? "");
  const [lastName, setLastName] = useState(nameParts.slice(1).join(" "));
  const [activeReference, setActiveReference] = useState<string | null>(initialReference ?? null);
  const [loading, setLoading] = useState(Boolean(initialReference));
  const [error, setError] = useState("");
  const [issuedTickets, setIssuedTickets] = useState<IssuedTicket[]>([]);
  const [ticketQrCodes, setTicketQrCodes] = useState<Record<string, string>>({});

  const selectedTier = tiers.find((tier) => tier.id === selectedTierId) ?? tiers[0];
  const subtotal = (selectedTier?.price ?? 0) * quantity;
  const serviceFee = subtotal <= 0 || event.serviceFeePayer === "ORGANIZER"
    ? 0
    : Math.round(subtotal * 0.035 + 100);
  const totalAmount = subtotal + serviceFee;

  useEffect(() => {
    let active = true;
    void Promise.all(issuedTickets.map(async (ticket) => [
      ticket.id,
      await generateTicketQrDataUrl(ticket.code),
    ] as const)).then((entries) => {
      if (active) setTicketQrCodes(Object.fromEntries(entries));
    }).catch((err) => console.error("Could not create ticket QR codes.", err));
    return () => { active = false; };
  }, [issuedTickets]);

  async function verifyReference(reference: string) {
    const { data } = await axios.get<{ status: string; tickets: IssuedTicket[] }>(
      `/api/paystack/verify?reference=${encodeURIComponent(reference)}`,
    );
    if (data.status === "PAID") {
      setIssuedTickets(data.tickets);
      setActiveReference(null);
      setError("");
      return true;
    }
    setActiveReference(reference);
    return false;
  }

  useEffect(() => {
    if (!initialReference) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void verifyReference(initialReference).catch(() => {
        if (!cancelled) setError("We could not confirm this payment yet. We’ll keep checking.");
      }).finally(() => {
        if (!cancelled) setLoading(false);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // Callback references are intentionally checked once when this page opens.
  }, [initialReference]);

  useEffect(() => {
    if (!activeReference) return;
    const timer = window.setInterval(() => {
      void verifyReference(activeReference).catch(() => undefined);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [activeReference]);

  async function startPaystackCheckout() {
    if (!selectedTier || loading || issuedTickets.length || !paystackEnabled) return;
    if (!email.trim() || !firstName.trim()) {
      setError("Enter your email and first name to continue.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const { data } = await axios.post<{ reference: string; access_code: string }>(
        "/api/paystack/initialize",
        {
          eventId: event.id,
          tierId: selectedTier.id,
          quantity,
          email: email.trim(),
          name: `${firstName} ${lastName}`.trim(),
        },
      );
      if (!data.access_code || !data.reference) throw new Error("Paystack did not return a checkout code.");
      setActiveReference(data.reference);
      const paystack = new Paystack();
      paystack.resumeTransaction(data.access_code, {
        onSuccess: ({ reference }) => {
          setLoading(true);
          void verifyReference(reference).catch(() => {
            setError("Payment received. Ticket confirmation is still processing.");
            setActiveReference(reference);
          }).finally(() => setLoading(false));
        },
        onCancel: () => {
          setActiveReference(null);
          setLoading(false);
        },
        onError: () => {
          setActiveReference(null);
          setLoading(false);
          setError("Paystack could not open checkout. Please try again.");
        },
      });
      setLoading(false);
    } catch (err) {
      setLoading(false);
      setError(getDisplayErrorMessage(err, "Could not start Paystack checkout."));
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">Ticket selection</h2>
          <span className="text-xs font-semibold text-slate-400">NGN (₦)</span>
        </div>

        {tiers.length ? (
          <div className="mt-4 space-y-2.5">
            {tiers.map((tier) => {
              const active = selectedTier?.id === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  disabled={Boolean(activeReference) || Boolean(issuedTickets.length)}
                  onClick={() => setSelectedTierId(tier.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-70 ${active ? "border-[#06301C] bg-[#F3FAF5] dark:border-[#0FA958] dark:bg-[#153524]" : "border-[#E6EFE9] bg-white dark:border-white/10 dark:bg-white/5"}`}
                >
                  <span>
                    <span className="block text-sm font-bold text-[#06301C] dark:text-white">{tier.name}</span>
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-white/60">{tier.description || `${formatNaira(tier.price)} each`}</span>
                    {tier.perks.length > 0 && <span className="mt-2 flex flex-wrap gap-1.5">{tier.perks.map((perk) => <span key={perk} className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[10px] font-semibold text-[#126B3A]">{perk}</span>)}</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-[#06301C] dark:text-white">{formatNaira(tier.price)}</span>
                    {active && (
                      <span className="flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-2 py-1 dark:border-white/15 dark:bg-[#0B1B12]">
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label="Remove one ticket"
                          onClick={(event) => { event.stopPropagation(); setQuantity((value) => Math.max(1, value - 1)); }}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
                        >−</span>
                        <span className="min-w-4 text-center text-xs font-bold">{quantity}</span>
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label="Add one ticket"
                          onClick={(event) => { event.stopPropagation(); setQuantity((value) => Math.min(20, value + 1)); }}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
                        >+</span>
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">Paid tickets are not available for this event.</p>
        )}

        <div className="mt-5 rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
          <p className="text-xs font-bold text-[#06301C] dark:text-white">Personal details <span className="text-red-500">*</span></p>
          <div className="mt-3 space-y-2.5">
            <input type="email" autoComplete="email" value={email} disabled={Boolean(activeReference) || Boolean(issuedTickets.length)} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" className="h-10 w-full rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1B12] dark:text-white" />
            <div className="grid grid-cols-2 gap-2.5">
              <input type="text" autoComplete="given-name" value={firstName} disabled={Boolean(activeReference) || Boolean(issuedTickets.length)} onChange={(event) => setFirstName(event.target.value)} placeholder="First name" className="h-10 rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1B12] dark:text-white" />
              <input type="text" autoComplete="family-name" value={lastName} disabled={Boolean(activeReference) || Boolean(issuedTickets.length)} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" className="h-10 rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1B12] dark:text-white" />
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-white/60">{formatNaira(subtotal)} + {formatNaira(serviceFee)} service fee</p>
            <p className="mt-0.5 text-base font-extrabold text-[#06301C] dark:text-white">{quantity} {quantity === 1 ? "ticket" : "tickets"} · {formatNaira(totalAmount)}</p>
          </div>
          <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-center text-[11px] font-bold text-[#06301C]">Pass issued after payment verification</span>
        </div>
      </section>

      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-6">
        <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">Pay for ticket</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-white/60">Choose Card, Pay with Bank, or Pay with Transfer inside secure Paystack checkout. Your pass appears after payment is verified.</p>

        {error && <div role="alert" className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700"><AlertCircle size={15} className="shrink-0" /><span>{error}</span></div>}

        {issuedTickets.length > 0 ? (
          <div className="mt-5 rounded-2xl border border-[#CFE8D8] bg-[#F3FAF5] p-5 dark:border-[#1B5A35] dark:bg-[#153524]">
            <div className="flex items-center gap-2 text-[#0FA958]"><CheckCircle2 size={20} /><h3 className="text-base font-extrabold text-[#06301C] dark:text-white">Payment confirmed · Tickets issued</h3></div>
            <p className="mt-1 text-xs text-slate-600 dark:text-white/70">Present these QR passes at the gate for check-in.</p>
            <div className="mt-4 space-y-2">
              {issuedTickets.map((ticket, index) => (
                <div key={ticket.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE8E0] bg-white px-4 py-3 dark:border-white/10 dark:bg-[#0B1B12]">
                  <div className="flex min-w-0 items-center gap-2">{ticketQrCodes[ticket.id] ? <Image src={ticketQrCodes[ticket.id]} alt={`QR pass for ticket ${index + 1}`} width={64} height={64} unoptimized className="rounded bg-white p-1" /> : <QrCode size={16} className="shrink-0 text-[#0FA958]" />}<span className="break-all font-mono text-xs font-bold text-[#06301C] dark:text-white">{ticket.code}</span></div>
                  <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-bold text-[#06301C]">Pass #{index + 1} · {ticket.status}</span>
                </div>
              ))}
            </div>
          </div>
        ) : activeReference ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
            <p className="font-extrabold">Waiting for Paystack confirmation</p>
            <p className="mt-2 text-xs leading-5">Your ticket will be issued automatically when Paystack confirms payment. You can keep this page open while we check.</p>
            <p className="mt-3 break-all font-mono text-xs">Reference: {activeReference}</p>
            {loading && <div className="mt-3 flex items-center gap-2 text-xs font-semibold"><LoaderCircle size={14} className="animate-spin" /> Checking payment</div>}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-[#E6EFE9] bg-[#F7FAF8] p-5 text-center dark:border-white/10 dark:bg-white/5">
            {!paystackEnabled ? <p className="text-xs text-amber-800">Paystack checkout is not configured. Please contact the event organizer.</p> : <p className="text-xs text-slate-600 dark:text-white/75">Pay {formatNaira(totalAmount)} securely. Nigerian bank payment and transfer options appear when enabled for the organizer’s Paystack account.</p>}
            <button type="button" onClick={() => void startPaystackCheckout()} disabled={loading || !selectedTier || !paystackEnabled || issuedTickets.length > 0} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-extrabold text-white transition hover:bg-[#0A4429] disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? <LoaderCircle size={15} className="animate-spin" /> : <CreditCard size={15} />}
              {loading ? "Connecting to Paystack…" : `Continue to payment · ${formatNaira(totalAmount)}`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
