"use client";

import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, CircleAlert, LoaderCircle, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getDisplayErrorMessage } from "@/lib/error-message";
import { generateTicketQrDataUrl } from "@/lib/qrGenerator";

type CallbackTicket = { id: string; code: string; status: string };
type CallbackState = "checking" | "paid" | "pending" | "error";

export default function PaystackCallbackClient() {
  const searchParams = useSearchParams();
  const reference =
    searchParams.get("reference")?.trim() ||
    searchParams.get("trxref")?.trim() ||
    "";
  const eventId = searchParams.get("eventId")?.trim() ?? "";
  const [state, setState] = useState<CallbackState>("checking");
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  const [tickets, setTickets] = useState<CallbackTicket[]>([]);
  const [ticketQrCodes, setTicketQrCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!reference) return;
    let active = true;

    async function verify() {
      try {
        const { data } = await axios.get<{
          status: string;
          alreadyPaid?: boolean;
          tickets: CallbackTicket[];
        }>(`/api/paystack/verify?reference=${encodeURIComponent(reference)}`);
        if (!active) return;
        if (data.status === "PAID") {
          setAlreadyPaid(Boolean(data.alreadyPaid));
          setTickets(data.tickets ?? []);
          setState("paid");
        } else {
          setState("pending");
        }
      } catch (verifyError) {
        if (!active) return;
        const status = axios.isAxiosError(verifyError)
          ? verifyError.response?.status
          : undefined;
        setError(
          status === 401
            ? "Sign in with the account used for this purchase, then check again."
            : getDisplayErrorMessage(verifyError, "We could not verify this payment."),
        );
        setState("error");
      }
    }

    void verify();
    return () => {
      active = false;
    };
  }, [reference, attempt]);

  useEffect(() => {
    if (tickets.length === 0) return;
    let active = true;
    void Promise.all(
      tickets.map(async (ticket) => [
        ticket.id,
        await generateTicketQrDataUrl(ticket.code),
      ] as const),
    )
      .then((entries) => {
        if (active) setTicketQrCodes(Object.fromEntries(entries));
      })
      .catch(() => {
        // Keep ticket codes visible even if QR rendering fails.
      });
    return () => {
      active = false;
    };
  }, [tickets]);

  const checkoutHref = eventId
    ? `/events/${encodeURIComponent(eventId)}/checkout?reference=${encodeURIComponent(reference)}`
    : "/my-events";
  const currentState = reference ? state : "error";
  const displayError = reference
    ? error
    : "Paystack did not return a transaction reference. Open checkout and try again.";

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-8">
      {currentState === "checking" ? (
        <div className="text-center">
          <LoaderCircle className="mx-auto animate-spin text-[#0FA958]" size={30} />
          <h1 className="mt-4 text-xl font-extrabold">Checking your payment</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
            We are confirming the transaction directly with Paystack.
          </p>
        </div>
      ) : currentState === "paid" ? (
        <>
          <div className="text-center">
            <CheckCircle2 className="mx-auto text-[#0FA958]" size={36} />
            <h1 className="mt-4 text-xl font-extrabold">
              {alreadyPaid ? "Payment already confirmed" : "Payment confirmed"}
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
              {alreadyPaid
                ? "This transaction was already verified and confirmed. Your ticket passes are ready below."
                : `Your payment was verified and your ticket${tickets.length === 1 ? " is" : "s are"} ready.`}
            </p>
          </div>
          {tickets.length > 0 && (
            <ul className="mt-6 space-y-2">
              {tickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#F3FAF5] px-4 py-3 dark:bg-white/5"
                >
                  <span className="flex items-center gap-2 text-xs font-bold">
                    {ticketQrCodes[ticket.id] ? (
                      <Image
                        src={ticketQrCodes[ticket.id]}
                        alt="Ticket QR pass"
                        width={56}
                        height={56}
                        unoptimized
                        className="rounded bg-white p-1"
                      />
                    ) : (
                      <Ticket size={15} className="text-[#0FA958]" />
                    )}
                    Ticket pass
                  </span>
                  <code className="text-xs font-bold">{ticket.code}</code>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={checkoutHref}
            className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#06301C] text-sm font-bold text-white hover:bg-[#0A4429]"
          >
            View my ticket
          </Link>
        </>
      ) : currentState === "pending" ? (
        <div className="text-center">
          <LoaderCircle className="mx-auto text-amber-500" size={32} />
          <h1 className="mt-4 text-xl font-extrabold">Payment not confirmed yet</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-white/60">
            Paystack has not confirmed this transaction. Wait a moment and check again; don&apos;t start another payment yet.
          </p>
          <button
            type="button"
            onClick={() => {
              setError("");
              setState("checking");
              setAttempt((value) => value + 1);
            }}
            className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#06301C] text-sm font-bold text-white hover:bg-[#0A4429]"
          >
            Check payment again
          </button>
        </div>
      ) : (
        <div className="text-center">
          <CircleAlert className="mx-auto text-red-500" size={34} />
          <h1 className="mt-4 text-xl font-extrabold">Payment check failed</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-white/60">{displayError}</p>
          <button
            type="button"
            onClick={() => {
              setError("");
              setState("checking");
              setAttempt((value) => value + 1);
            }}
            className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#06301C] text-sm font-bold text-white hover:bg-[#0A4429]"
          >
            Try again
          </button>
        </div>
      )}
      {reference && (
        <p className="mt-5 break-all text-center text-[11px] text-slate-400">
          Reference: {reference}
        </p>
      )}
    </section>
  );
}
