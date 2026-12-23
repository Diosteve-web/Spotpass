"use client";

import axios from "axios";
import Image from "next/image";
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
  Ticket,
} from "lucide-react";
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
  bankTransferEnabled: boolean;
  cardPaymentEnabled: boolean;
  userEmail?: string;
  userName?: string;
};

type IssuedTicket = {
  id: string;
  code: string;
  status: string;
};

type BankTransferDetails = {
  bankName: string;
  accountName: string;
  accountNumber: string;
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
  bankTransferEnabled,
  cardPaymentEnabled,
  userEmail = "",
  userName = "",
}: CheckoutClientProps) {
  const nameParts = userName.trim().split(/\s+/);

  const [selectedTierId, setSelectedTierId] = useState(
    tiers.some((t) => t.id === initialTierId) ? initialTierId! : (tiers[0]?.id ?? ""),
  );
  const [quantity, setQuantity] = useState(Math.min(20, Math.max(1, initialQty)));
  const [forMe, setForMe] = useState(true);
  const [email, setEmail] = useState(userEmail);
  const [firstName, setFirstName] = useState(nameParts[0] ?? "");
  const [lastName, setLastName] = useState(nameParts.slice(1).join(" "));
  const [tab, setTab] = useState<"BANK_TRANSFER" | "CARD">(
    bankTransferEnabled ? "BANK_TRANSFER" : "CARD",
  );

  const [copied, setCopied] = useState(false);
  const [activeReference, setActiveReference] = useState<string | null>(null);
  const [bankDetails, setBankDetails] = useState<BankTransferDetails | null>(null);
  const [transferRequested, setTransferRequested] = useState(false);
  const [ticketQrCodes, setTicketQrCodes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(Boolean(initialReference));
  const [error, setError] = useState("");
  const [issuedTickets, setIssuedTickets] = useState<IssuedTicket[]>([]);

  const selectedTier = tiers.find((t) => t.id === selectedTierId) ?? tiers[0];
  const subtotal = (selectedTier?.price ?? 0) * quantity;
  const serviceFee =
    subtotal <= 0 || event.serviceFeePayer === "ORGANIZER"
      ? 0
      : Math.round(subtotal * 0.035 + 100);
  const totalAmount = subtotal + serviceFee;

  useEffect(() => {
    let active = true;
    void Promise.all(
      issuedTickets.map(async (ticket) => [
        ticket.id,
        await generateTicketQrDataUrl(ticket.code),
      ] as const),
    )
      .then((entries) => {
        if (active) setTicketQrCodes(Object.fromEntries(entries));
      })
      .catch((err) => {
        console.error("Could not create ticket QR codes.", err);
      });
    return () => {
      active = false;
    };
  }, [issuedTickets]);

  // Verify Paystack callback if ?reference=... is present
  useEffect(() => {
    if (!initialReference) return;
    let cancelled = false;
    axios
      .get<{ status: string; tickets: IssuedTicket[] }>(
        `/api/paystack/verify?reference=${encodeURIComponent(initialReference)}`,
      )
      .then(({ data }) => {
        if (!cancelled && data.status === "PAID") {
          setIssuedTickets(data.tickets);
        } else if (!cancelled && data.status === "AWAITING_VERIFICATION") {
          setActiveReference(initialReference);
          setTransferRequested(true);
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

  useEffect(() => {
    if (!activeReference || !transferRequested) return;
    let cancelled = false;
    const checkStatus = async () => {
      try {
        const { data } = await axios.get<{
          status: string;
          tickets: IssuedTicket[];
        }>(`/api/paystack/verify?reference=${encodeURIComponent(activeReference)}`);
        if (!cancelled && data.status === "PAID") setIssuedTickets(data.tickets);
      } catch {
        // Keep the pending state visible; the organizer can still complete review.
      }
    };
    const timer = window.setInterval(() => void checkStatus(), 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeReference, transferRequested]);

  async function handleCopyAccount() {
    if (!bankDetails) return;
    await navigator.clipboard.writeText(bankDetails.accountNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleStartBankTransfer() {
    if (!selectedTier || loading) return;
    setLoading(true);
    setError("");

    try {
      const { data } = await axios.post<{
        reference: string;
        free?: boolean;
        tickets?: IssuedTicket[];
        bankDetails?: BankTransferDetails;
      }>("/api/payments/initialize", {
        eventId: event.id,
        tierId: selectedTier.id,
        quantity,
        email: email.trim(),
        name: `${firstName} ${lastName}`.trim(),
        method: "BANK_TRANSFER",
      });
      if (data.free && data.tickets) {
        setIssuedTickets(data.tickets);
        setLoading(false);
        return;
      }

      if (!data.bankDetails) throw new Error("Bank details were not returned.");
      setActiveReference(data.reference);
      setBankDetails(data.bankDetails);
    } catch (err) {
      setError(getDisplayErrorMessage(err, "Could not prepare bank transfer."));
    } finally {
      setLoading(false);
    }
  }

  async function handleBankTransferAlert() {
    if (!activeReference || loading || transferRequested) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await axios.post<{
        status: string;
        tickets?: IssuedTicket[];
      }>("/api/payments/confirm-transfer", { reference: activeReference });
      if (data.status === "PAID" && data.tickets) {
        setIssuedTickets(data.tickets);
      } else if (data.status === "AWAITING_VERIFICATION") {
        setTransferRequested(true);
        const url = new URL(window.location.href);
        url.searchParams.set("reference", activeReference);
        window.history.replaceState(null, "", url);
      }
    } catch (err) {
      setError(getDisplayErrorMessage(err, "Could not submit the transfer for review."));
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
      }>("/api/paystack/initialize", {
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
      setError(getDisplayErrorMessage(err, "Paystack checkout failed."));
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
                onClick={() => {
                  if (!activeReference) setSelectedTierId(tier.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!activeReference && (e.key === "Enter" || e.key === " ")) {
                    setSelectedTierId(tier.id);
                  }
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
                        disabled={Boolean(activeReference)}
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
                        disabled={Boolean(activeReference)}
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
            disabled={Boolean(activeReference)}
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
              disabled={Boolean(activeReference)}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="h-10 w-full rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={firstName}
                disabled={Boolean(activeReference)}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="h-10 rounded-xl border border-[#DCE8E0] bg-white px-3 text-xs text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white"
              />
              <input
                type="text"
                value={lastName}
                disabled={Boolean(activeReference)}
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
            Ticket pass after payment verification
          </span>
        </div>
      </section>

      {/* Right Card: Pay for ticket */}
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6 lg:col-span-6">
        <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
          Pay for ticket
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-white/60">
            Card payments are verified by Paystack. Bank transfers are reviewed by the event organizer.
        </p>

        {/* Payment Method Tabs */}
        <div
          className={`mt-4 grid gap-2 rounded-full bg-[#EEF5F0] p-1 dark:bg-white/5 ${
            bankTransferEnabled && cardPaymentEnabled ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          {bankTransferEnabled && (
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
          )}
          {cardPaymentEnabled && (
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
          )}
        </div>

        {!bankTransferEnabled && !cardPaymentEnabled && totalAmount > 0 && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-800">
            Online payments are not configured for this event. Please contact the organizer.
          </p>
        )}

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
              Present these QR passes at the gate for check-in.
            </p>
            <div className="mt-4 space-y-2">
              {issuedTickets.map((ticket, index) => (
                <div
                  key={ticket.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE8E0] bg-white px-4 py-3 dark:border-white/10 dark:bg-[#0B1B12]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {ticketQrCodes[ticket.id] ? (
                      <Image
                        src={ticketQrCodes[ticket.id]}
                        alt={`QR pass for ticket ${index + 1}`}
                        width={64}
                        height={64}
                        unoptimized
                        className="rounded bg-white p-1"
                      />
                    ) : (
                      <QrCode size={16} className="shrink-0 text-[#0FA958]" />
                    )}
                    <span className="break-all font-mono text-xs font-bold text-[#06301C] dark:text-white">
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
        ) : transferRequested ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
            <p className="font-extrabold">Transfer submitted for organizer review</p>
            <p className="mt-2 text-xs leading-5">
              Your ticket is not issued yet. The organizer must confirm that the money arrived in their bank account.
            </p>
            <p className="mt-3 break-all font-mono text-xs">Reference: {activeReference}</p>
          </div>
        ) : tab === "BANK_TRANSFER" && bankTransferEnabled ? (
          <div className="mt-4 space-y-3">
            {!bankDetails ? (
              <div className="rounded-2xl border border-[#DCE8E0] bg-[#F7FAF8] p-5 text-center dark:border-white/10 dark:bg-white/5">
                <p className="text-xs text-slate-600 dark:text-white/70">
                  Request transfer instructions for {formatNaira(totalAmount)}. The organizer reviews transfers before tickets are issued.
                </p>
                <button
                  type="button"
                  onClick={handleStartBankTransfer}
                  disabled={loading || !selectedTier}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-extrabold text-white disabled:opacity-60"
                >
                  {loading ? <LoaderCircle size={15} className="animate-spin" /> : <Landmark size={15} />}
                  Get transfer instructions
                </button>
              </div>
            ) : (
              <>
                <div className="rounded-2xl bg-[#06301C] p-5 text-white">
                  <p className="text-[11px] font-medium text-white/75">Transfer exact amount</p>
                  <p className="mt-2 text-3xl font-extrabold tracking-tight">{formatNaira(totalAmount)}</p>
                  <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] text-white/60">Bank Name</p>
                      <p className="font-bold">{bankDetails.bankName}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-white/60">Account Name</p>
                      <p className="font-bold">{bankDetails.accountName}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between rounded-xl bg-white/10 px-4 py-3">
                    <div>
                      <p className="text-[10px] text-white/60">Account Number</p>
                      <p className="font-mono text-base font-extrabold tracking-wider">{bankDetails.accountNumber}</p>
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
                  <p className="mt-3 break-all text-[11px] text-white/75">
                    Use this transfer reference: <span className="font-mono font-bold">{activeReference}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBankTransferAlert}
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-extrabold text-white transition hover:bg-[#0A4429] disabled:opacity-60"
                >
                  {loading ? <LoaderCircle size={15} className="animate-spin" /> : <BellRing size={15} />}
                  I&apos;ve sent the transfer
                </button>
              </>
            )}
          </div>
        ) : totalAmount === 0 ? (
          <div className="mt-4 rounded-2xl border border-[#E6EFE9] bg-[#F7FAF8] p-5 text-center dark:border-white/10 dark:bg-white/5">
            <p className="text-xs text-slate-600 dark:text-white/75">
              This ticket is free. Claim it to receive your QR pass.
            </p>
            <button
              type="button"
              onClick={handlePaystackCard}
              disabled={loading || !selectedTier}
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-xs font-extrabold text-white transition hover:bg-[#0A4429] disabled:opacity-60"
            >
              {loading ? <LoaderCircle size={15} className="animate-spin" /> : <Ticket size={15} />}
              Claim free ticket
            </button>
          </div>
        ) : cardPaymentEnabled ? (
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
        ) : null}

      </section>
    </div>
  );
}
