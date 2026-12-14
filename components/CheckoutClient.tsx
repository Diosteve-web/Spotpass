"use client";

import axios from "axios";
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  LoaderCircle,
  QrCode,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { EventTierItem } from "@/components/EventDetailClient";

export type PaymentAlertItem = {
  id: string;
  reference: string | null;
  attendeeName: string;
  amount: number;
  paymentMethod: "BANK_TRANSFER" | "CARD";
  status: string;
  createdAt: string;
};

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
  initialAlerts: PaymentAlertItem[];
  userEmail?: string;
  userName?: string;
};

type IssuedTicket = {
  id: string;
  code: string;
  status: string;
};

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export default function CheckoutClient({
  event,
  tiers,
  initialTierId,
  initialQty = 1,
  initialReference,
  initialAlerts,
  userEmail = "",
  userName = "",
}: CheckoutClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const nameParts = userName.trim().split(/\s+/);

  const [selectedTierId, setSelectedTierId] = useState(
    tiers.some((t) => t.id === initialTierId) ? initialTierId! : (tiers[0]?.id ?? ""),
  );
  const [quantity, setQuantity] = useState(Math.min(20, Math.max(1, initialQty)));
  const [forMe, setForMe] = useState(true);
  const [email, setEmail] = useState(userEmail);
  const [firstName, setFirstName] = useState(nameParts[0] ?? "");
  const [lastName, setLastName] = useState(nameParts.slice(1).join(" "));
  const [tab, setTab] = useState<"BANK_TRANSFER" | "CARD">("BANK_TRANSFER");

  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [activeReference, setActiveReference] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [issuedTickets, setIssuedTickets] = useState<IssuedTicket[]>([]);
  const [alerts, setAlerts] = useState<PaymentAlertItem[]>(initialAlerts);

  const selectedTier = tiers.find((t) => t.id === selectedTierId) ?? tiers[0];
  const subtotal = (selectedTier?.price ?? 0) * quantity;
  const serviceFee =
    subtotal <= 0 || event.serviceFeePayer === "ORGANIZER"
      ? 0
      : Math.round(subtotal * 0.035 + 100);
  const totalAmount = subtotal + serviceFee;

  // Countdown timer for Bank Transfer window
  useEffect(() => {
    if (tab !== "BANK_TRANSFER" || issuedTickets.length > 0) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [tab, issuedTickets.length]);

  // Verify Paystack callback if ?reference=... is present
  useEffect(() => {
    if (!initialReference) return;
    let cancelled = false;
    setLoading(true);
    axios
      .get<{ status: string; tickets: IssuedTicket[] }>(
        `/api/payments/verify?reference=${encodeURIComponent(initialReference)}`,
      )
      .then(({ data }) => {
        if (!cancelled && data.status === "PAID") {
          setIssuedTickets(data.tickets);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not verify Paystack payment yet.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialReference]);

  // Live payment alerts WebSocket subscription
  useEffect(() => {
    const channel = supabase
      .channel(`payment-alerts-event-${event.id}`)
      .on("broadcast", { event: "payment" }, (payload) => {
        const incoming = payload.payload as PaymentAlertItem | undefined;
        if (!incoming?.id) return;
        setAlerts((prev) =>
          prev.some((a) => a.id === incoming.id) ? prev : [incoming, ...prev].slice(0, 6),
        );
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, event.id]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  async function handleCopyAccount() {
    await navigator.clipboard.writeText("9901847261");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleBankTransferAlert() {
    if (!selectedTier || loading) return;
    setLoading(true);
    setError("");

    try {
      let ref = activeReference;
      if (!ref) {
        const initRes = await axios.post<{
          reference: string;
          free?: boolean;
          tickets?: IssuedTicket[];
        }>("/api/payments/initialize", {
          eventId: event.id,
          tierId: selectedTier.id,
          quantity,
          email: email.trim(),
          name: `${firstName} ${lastName}`.trim(),
          method: "BANK_TRANSFER",
        });
        if (initRes.data.free && initRes.data.tickets) {
          setIssuedTickets(initRes.data.tickets);
          setLoading(false);
          return;
        }
        ref = initRes.data.reference;
        setActiveReference(ref);
      }

      const confirmRes = await axios.post<{
        confirmed: boolean;
        tickets: IssuedTicket[];
      }>("/api/payments/confirm-transfer", { reference: ref });

      setIssuedTickets(confirmRes.data.tickets);
    } catch (err) {
      if (axios.isAxiosError<{ error?: string }>(err)) {
        setError(err.response?.data?.error || "Could not send transfer alert.");
      } else {
        setError("Could not send transfer alert.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handlePaystackCard() {
    if (!selectedTier || loading) return;
    setLoading(true);
    setError("");

    try {
      const { data } = await axios.post<{
        free?: boolean;
        tickets?: IssuedTicket[];
        authorization_url?: string;
      }>("/api/payments/initialize", {
        eventId: event.id,
        tierId: selectedTier.id,
        quantity,
        email: email.trim(),
        name: `${firstName} ${lastName}`.trim(),
        method: "CARD",
      });

      if (data.free && data.tickets) {
        setIssuedTickets(data.tickets);
        setLoading(false);
        return;
      }

      if (data.authorization_url) {
        window.location.href = data.authorization_url;
        return;
      }
      setError("Paystack checkout URL was not returned.");
    } catch (err) {
      if (axios.isAxiosError<{ error?: string }>(err)) {
        setError(err.response?.data?.error || "Paystack checkout failed.");
      } else {
        setError("Paystack checkout failed.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Card: Ticket selection */}
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
            Ticket selection
          </h2>
          <span className="text-xs font-semibold text-slate-400">NGN (₦)</span>
        </div>

        <div className="mt-4 space-y-2.5">
          {tiers.map((tier) => {
            const active = selectedTier?.id === tier.id;
            return (
              <div
                key={tier.id}
                onClick={() => setSelectedTierId(tier.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setSelectedTierId(tier.id);
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                  active
                    ? "border-[#06301C] bg-[#F3FAF5] dark:border-[#0FA958] dark:bg-[#153524]"
                    : "border-[#E6EFE9] bg-white dark:border-white/10 dark:bg-white/5"
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-[#06301C] dark:text-white">
                    {tier.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-white/60">
                    {tier.description || `${formatNaira(tier.price)} each`}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-extrabold text-[#06301C] dark:text-white">
                    {formatNaira(tier.price)}
                  </span>
                  {active && (
                    <div
                      className="flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-2 py-1 dark:border-white/15 dark:bg-[#0B1B12]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-[#06301C] hover:bg-[#E8F5E9] dark:text-white"
                      >
                        -
                      </button>
                      <span className="min-w-4 text-center text-xs font-bold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-[#06301C] hover:bg-[#E8F5E9] dark:text-white"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-white/75">
          <input
            type="checkbox"
            checked={forMe}
            onChange={(e) => setForMe(e.target.checked)}
            className="h-4 w-4 rounded accent-[#06301C]"
          />
          All tickets are for me
        </label>

        <div className="mt-5 rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
          <p className="text-xs font-bold text-[#06301C] dark:text-white">
            Personal Details <span className="text-red-500">*</span>
          </p>
          <div className="mt-3 space-y-2.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="h-10 w-full rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="h-10 rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white"
              />
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="h-10 rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-white/60">
              {formatNaira(subtotal)} + {formatNaira(serviceFee)} service fee
            </p>
            <p className="mt-0.5 text-base font-extrabold text-[#06301C] dark:text-white">
              {quantity} {quantity === 1 ? "ticket" : "tickets"} · {formatNaira(totalAmount)}
            </p>
          </div>
          <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-[11px] font-bold text-[#06301C]">
            Instant QR
          </span>
        </div>
      </section>

      {/* Right Card: Pay for ticket */}
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-6">
        <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
          Pay for ticket
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-white/60">
          Pay by Bank Transfer first or Card, then send your payment alert on the website.
        </p>

        {/* Payment Method Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-full bg-[#EEF5F0] p-1 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setTab("BANK_TRANSFER")}
            className={`flex h-9 items-center justify-center gap-2 rounded-full text-xs font-bold transition ${
              tab === "BANK_TRANSFER"
                ? "bg-[#06301C] text-white"
                : "text-slate-600 dark:text-white/70"
            }`}
          >
            <Landmark size={14} />
            Bank Transfer
          </button>
          <button
            type="button"
            onClick={() => setTab("CARD")}
            className={`flex h-9 items-center justify-center gap-2 rounded-full text-xs font-bold transition ${
              tab === "CARD"
                ? "bg-[#06301C] text-white"
                : "text-slate-600 dark:text-white/70"
            }`}
          >
            <CreditCard size={14} />
            Card Payment
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {issuedTickets.length > 0 ? (
          <div className="mt-5 rounded-2xl border border-[#CFE8D8] bg-[#F3FAF5] p-5 dark:border-[#1B5A35] dark:bg-[#153524]">
            <div className="flex items-center gap-2 text-[#0FA958]">
              <CheckCircle2 size={20} />
              <h3 className="text-base font-extrabold text-[#06301C] dark:text-white">
                Payment Confirmed · Tickets Issued!
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-white/70">
              Present these QR pass codes at the gate for instant check-in.
            </p>
            <div className="mt-4 space-y-2">
              {issuedTickets.map((ticket, index) => (
                <div
                  key={ticket.id}
                  className="flex items-center justify-between rounded-xl border border-[#DCE8E0] bg-white px-4 py-3 dark:border-white/10 dark:bg-[#0B1B12]"
                >
                  <div className="flex items-center gap-2">
                    <QrCode size={16} className="text-[#0FA958]" />
                    <span className="font-mono text-xs font-bold text-[#06301C] dark:text-white">
                      {ticket.code}
                    </span>
                  </div>
                  <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-bold text-[#06301C]">
                    Pass #{index + 1} · {ticket.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : tab === "BANK_TRANSFER" ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl bg-[#06301C] p-5 text-white">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-white/75">
                  Transfer exact amount
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
                  Expires in {mins}:{secs}
                </span>
              </div>

              <p className="mt-2 text-3xl font-extrabold tracking-tight">
                {formatNaira(totalAmount)}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[10px] text-white/60">Bank Name</p>
                  <p className="font-bold">Providus Bank (Spotpass)</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/60">Account Name</p>
                  <p className="font-bold">Spotpass / {event.organizerName}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-white/10 px-4 py-3">
                <div>
                  <p className="text-[10px] text-white/60">Account Number</p>
                  <p className="font-mono text-base font-extrabold tracking-wider">
                    9901847261
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#06301C]"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBankTransferAlert}
              disabled={loading || !selectedTier}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-extrabold text-white transition hover:bg-[#0A4429] disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <BellRing size={15} />
              )}
              I&apos;ve Sent Transfer · Send Payment Alert
            </button>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-[#E6EFE9] bg-[#F7FAF8] p-5 text-center dark:border-white/10 dark:bg-white/5">
            <p className="text-xs text-slate-600 dark:text-white/75">
              Pay securely with Visa, Mastercard, Verve, or USSD via Paystack.
            </p>
            <button
              type="button"
              onClick={handlePaystackCard}
              disabled={loading || !selectedTier}
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-extrabold text-white transition hover:bg-[#0A4429] disabled:opacity-60"
            >
              {loading ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <CreditCard size={15} />
              )}
              Pay {formatNaira(totalAmount)} with Paystack
            </button>
          </div>
        )}

        {/* Website payment alerts live list */}
        <div className="mt-5 rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#06301C] dark:text-white">
              Website payment alerts
            </p>
            <span className="text-[10px] font-semibold text-[#0FA958]">
              Live to host
            </span>
          </div>

          {alerts.length === 0 ? (
            <p className="mt-2 text-[11px] text-slate-500 dark:text-white/60">
              No confirmed payments yet. New transfers and card payments will appear here in real time.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="truncate text-slate-600 dark:text-white/80">
                    {alert.attendeeName} · {formatNaira(alert.amount)} ·{" "}
                    {alert.paymentMethod === "BANK_TRANSFER" ? "Bank Transfer" : "Card"}
                  </span>
                  <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[10px] font-bold text-[#06301C]">
                    Paid
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
