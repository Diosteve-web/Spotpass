"use client";

import axios from "axios";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Landmark, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { getDisplayErrorMessage } from "@/lib/error-message";

export type TransferReviewItem = {
  id: string;
  reference: string;
  quantity: number;
  amount: number;
  attendeeName: string;
  attendeeEmail: string;
  eventId: string;
  eventTitle: string;
  tierName: string;
  createdAt: string;
};

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(value)}`;
}

export default function OrganizerPaymentsClient({
  initialRequests,
}: {
  initialRequests: TransferReviewItem[];
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function approve(request: TransferReviewItem) {
    const accepted = window.confirm(
      `Have you confirmed receipt of ${formatNaira(request.amount)} in your bank account? Approving issues ${request.quantity} ticket(s) to ${request.attendeeName}.`,
    );
    if (!accepted) return;

    setBusyId(request.id);
    setError("");
    setNotice("");
    try {
      await axios.post("/api/payments/verify-transfer", {
        reference: request.reference,
      });
      setRequests((current) => current.filter((item) => item.id !== request.id));
      setNotice(`Transfer approved for ${request.attendeeName}. Tickets have been issued.`);
    } catch (err) {
      setError(getDisplayErrorMessage(err, "Could not approve this transfer."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/organizer/dashboard"
        className="inline-flex items-center gap-2 rounded-full border border-[#DCE8E0] bg-white px-4 py-2 text-xs font-bold text-[#06301C] dark:border-white/10 dark:bg-white/5 dark:text-white"
      >
        <ArrowLeft size={14} />
        Organizer dashboard
      </Link>

      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0FA958]">
          Organizer payments
        </p>
        <h1 className="mt-1 text-3xl font-extrabold">Transfer review</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-white/65">
          Check your bank statement before approving a request. Spotpass does not verify bank transfers automatically.
        </p>
      </header>

      {error && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-2xl bg-[#E8F5E9] p-4 text-sm font-semibold text-[#06301C]">{notice}</p>}

      {requests.length === 0 ? (
        <section className="rounded-3xl border border-[#DCE8E0] bg-white p-8 text-center dark:border-white/10 dark:bg-[#10251a]">
          <CheckCircle2 className="mx-auto text-[#0FA958]" size={28} />
          <h2 className="mt-3 text-lg font-bold">No transfer requests to review</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-white/60">
            New requests will appear here after attendees submit their transfer details.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {requests.map((request) => (
            <article
              key={request.id}
              className="rounded-3xl border border-[#DCE8E0] bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a]"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <p className="text-lg font-extrabold">{request.eventTitle}</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-white/70">
                    {request.attendeeName} · {request.attendeeEmail}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
                    {request.tierName} · {request.quantity} ticket(s) · {new Date(request.createdAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
                  </p>
                  <p className="mt-3 break-all font-mono text-xs text-slate-500">
                    Transfer reference: {request.reference}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-3 sm:items-end">
                  <span className="text-xl font-extrabold">{formatNaira(request.amount)}</span>
                  <button
                    type="button"
                    onClick={() => void approve(request)}
                    disabled={busyId !== null}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#06301C] px-4 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {busyId === request.id ? <LoaderCircle size={14} className="animate-spin" /> : <Landmark size={14} />}
                    Confirm funds received
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
