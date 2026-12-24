"use client";

import axios from "axios";
import Link from "next/link";
import {
  BarChart3,
  BellRing,
  CalendarDays,
  MapPin,
  Plus,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { getDisplayErrorMessage } from "@/lib/error-message";
import WithdrawalPanel from "@/components/WithdrawalPanel";

export type DashboardEventItem = {
  id: string;
  title: string;
  location: string;
  startsAt: string;
  ticketsSold: number;
  revenue: number;
  hasPaidTickets: boolean;
};

export type DashboardAlertItem = {
  id: string;
  eventId: string;
  eventTitle: string;
  attendeeName: string;
  amount: number;
  organizerNetAmount?: number;
  paymentMethod: "BANK_TRANSFER" | "CARD";
  paymentChannel?: string | null;
  status: string;
  createdAt: string;
};

export type DashboardPayoutAccount = {
  bankCode: string;
  bankName: string;
  accountName: string;
  accountNumberMasked: string;
  verifiedAt: string;
} | null;

export type DashboardPendingPayout = {
  id: string;
  amount: number;
  status: "PENDING" | "PROCESSING";
  createdAt: string;
  bankName: string;
  accountNumberMasked: string;
} | null;

type OrganizerDashboardClientProps = {
  organizerId: string;
  events: DashboardEventItem[];
  initialAlerts: DashboardAlertItem[];
  initialPayoutAccount: DashboardPayoutAccount;
  initialPendingPayout: DashboardPendingPayout;
  stats: {
    eventsHosted: number;
    totalRevenue: number;
    ticketsSold: number;
    attendeesCount: number;
    totalWithdrawn: number;
    pendingClearance: number;
  };
};

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export default function OrganizerDashboardClient({
  organizerId,
  events,
  initialAlerts,
  initialPayoutAccount,
  initialPendingPayout,
  stats,
}: OrganizerDashboardClientProps) {
  const [tab, setTab] = useState<"EVENTS" | "PAYMENTS" | "INSIGHTS">("PAYMENTS");
  const [alerts, setAlerts] = useState<DashboardAlertItem[]>(initialAlerts);
  const [totalRevenue, setTotalRevenue] = useState(stats.totalRevenue);
  const [ticketsSold, setTicketsSold] = useState(stats.ticketsSold);
  const [attendeesCount, setAttendeesCount] = useState(stats.attendeesCount);
  const [totalWithdrawn, setTotalWithdrawn] = useState(stats.totalWithdrawn);
  const [pendingClearance, setPendingClearance] = useState(stats.pendingClearance);
  const [payoutAccount, setPayoutAccount] = useState(initialPayoutAccount);
  const [pendingPayout, setPendingPayout] = useState(initialPendingPayout);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");
  const [withdrawSuccess, setWithdrawSuccess] = useState("");
  const [editingAccount, setEditingAccount] = useState(false);
  const [banks, setBanks] = useState<Array<{ name: string; code: string }>>([]);
  const [bankCode, setBankCode] = useState("");
  const [newAccountNumber, setNewAccountNumber] = useState("");
  const [verifiedAccountName, setVerifiedAccountName] = useState("");
  const [verifiedBankName, setVerifiedBankName] = useState("");
  const [verifyingAccount, setVerifyingAccount] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountNotice, setAccountNotice] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancellingPayout, setCancellingPayout] = useState(false);

  const availableBalance = Math.max(0, totalRevenue - totalWithdrawn - pendingClearance);
  const currentEvent = events[0] ?? null;

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const { data } = await axios.get<{
          totalRevenue: number;
          ticketsSold: number;
          attendeesCount: number;
          totalWithdrawn: number;
          pendingClearance: number;
          alerts: DashboardAlertItem[];
          payoutAccount: DashboardPayoutAccount;
          pendingPayout: DashboardPendingPayout;
        }>("/api/organizer/dashboard/summary");
        if (!active) return;
        setAlerts(data.alerts);
        setTotalRevenue(data.totalRevenue);
        setTicketsSold(data.ticketsSold);
        setAttendeesCount(data.attendeesCount);
        setTotalWithdrawn(data.totalWithdrawn);
        setPendingClearance(data.pendingClearance);
        setPayoutAccount(data.payoutAccount);
        setPendingPayout(data.pendingPayout);
      } catch {
        // Keep the last authenticated dashboard values if a refresh fails.
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [organizerId]);

  async function handleWithdraw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setWithdrawError("");
    setWithdrawSuccess("");
    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount < 1000 || Math.round(amount * 100) !== amount * 100) {
      setWithdrawError("Enter at least ₦1,000, with no more than two decimal places.");
      return;
    }
    if (amount > availableBalance) {
      setWithdrawError("Your available balance is " + formatNaira(availableBalance) + ".");
      return;
    }
    setWithdrawing(true);
    try {
      const { data } = await axios.post<{
        payout: { id: string; amount: number; status: "PENDING"; createdAt: string; bankName: string; accountNumberMasked: string };
        available: number;
      }>("/api/payouts/withdraw", { amount });
      setPendingPayout(data.payout);
      setPendingClearance((prev) => prev + data.payout.amount);
      setWithdrawAmount("");
      setWithdrawSuccess("Withdrawal request for " + formatNaira(data.payout.amount) + " submitted for review.");
    } catch (err) {
      setWithdrawError(getDisplayErrorMessage(err, "Withdrawal failed."));
    } finally {
      setWithdrawing(false);
    }
  }

  async function openAccountEditor() {
    setEditingAccount(true);
    setAccountError("");
    setAccountNotice("");
    if (banks.length) return;
    try {
      const { data } = await axios.get<{ banks: Array<{ name: string; code: string }> }>("/api/payouts/banks");
      setBanks(data.banks);
    } catch (error) {
      setAccountError(getDisplayErrorMessage(error, "Could not load Nigerian banks."));
    }
  }

  function closeAccountEditor() {
    setEditingAccount(false);
    setAccountError("");
  }

  function updatePayoutAccountNumber(value: string) {
    setNewAccountNumber(value);
    setVerifiedAccountName("");
    setVerifiedBankName("");
  }

  async function verifyPayoutAccount() {
    setAccountError("");
    setAccountNotice("");
    if (!bankCode || !/^\d{10}$/.test(newAccountNumber.trim())) {
      setAccountError("Choose a bank and enter its 10-digit account number.");
      return;
    }
    setVerifyingAccount(true);
    try {
      const { data } = await axios.post<{ bankName: string; accountName: string }>("/api/payouts/verify-account", {
        bankCode,
        accountNumber: newAccountNumber.trim(),
      });
      setVerifiedAccountName(data.accountName);
      setVerifiedBankName(data.bankName);
    } catch (error) {
      setVerifiedAccountName("");
      setVerifiedBankName("");
      setAccountError(getDisplayErrorMessage(error, "Could not verify this account."));
    } finally {
      setVerifyingAccount(false);
    }
  }

  async function savePayoutAccount() {
    setSavingAccount(true);
    setAccountError("");
    try {
      const { data } = await axios.put<{ account: NonNullable<DashboardPayoutAccount> }>("/api/payouts/account", {
        bankCode,
        accountNumber: newAccountNumber.trim(),
      });
      setPayoutAccount(data.account);
      setEditingAccount(false);
      setNewAccountNumber("");
      setVerifiedAccountName("");
      setAccountNotice("Payout account updated and verified.");
    } catch (error) {
      setAccountError(getDisplayErrorMessage(error, "Could not save this payout account."));
    } finally {
      setSavingAccount(false);
    }
  }

  async function cancelPendingPayout() {
    if (!pendingPayout) return;
    setCancellingPayout(true);
    try {
      await axios.post("/api/payouts/" + pendingPayout.id + "/cancel");
      setPendingClearance((value) => Math.max(0, value - pendingPayout.amount));
      setPendingPayout(null);
      setConfirmCancel(false);
      setWithdrawSuccess("Withdrawal request cancelled. The amount is available again.");
      setWithdrawError("");
    } catch (error) {
      setWithdrawError(getDisplayErrorMessage(error, "This withdrawal can no longer be cancelled."));
    } finally {
      setCancellingPayout(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
            Organizer Studio
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[#06301C] dark:text-white">
            My events
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/organizer/dashboard/payments"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#DCE8E0] bg-white px-4 text-sm font-bold text-[#06301C] transition hover:bg-[#EEF5F0] dark:border-white/10 dark:bg-white/5 dark:text-white"
          >
            Review transfers
          </Link>
          <Link
            href="/organizer/create"
            className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-[#06301C] px-5 text-sm font-bold text-white transition hover:bg-[#0A4429]"
          >
            <Plus size={16} />
            Create event
          </Link>
        </div>
      </div>

      {/* Top 4 Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">
            Events Hosted
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#06301C] dark:text-white">
            {stats.eventsHosted}
          </p>
        </div>

        <div className="rounded-3xl bg-[#06301C] p-5 text-white shadow-sm">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#9BE0B4]">
            Total Revenue
          </p>
          <p className="mt-2 text-2xl font-extrabold">{formatNaira(totalRevenue)}</p>
        </div>

        <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">
            Tickets Sold
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#06301C] dark:text-white">
            {ticketsSold}
          </p>
        </div>

        <div className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">
            Attendees
          </p>
          <p className="mt-2 text-2xl font-extrabold text-[#06301C] dark:text-white">
            {attendeesCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-full bg-[#EEF5F0] p-1 dark:bg-white/5">
        {(
          [
            { id: "EVENTS", label: "Events" },
            { id: "PAYMENTS", label: "Payments" },
            { id: "INSIGHTS", label: "Insights" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-full px-5 py-2 text-xs font-bold transition ${
              tab === item.id
                ? "bg-[#06301C] text-white"
                : "text-slate-600 hover:text-[#06301C] dark:text-white/70"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "EVENTS" ? (
        <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
              Your Created Events
            </h2>
            <span className="text-xs text-slate-500">{events.length} total</span>
          </div>

          {events.length === 0 ? (
            <div className="rounded-2xl bg-[#F7FAF8] p-8 text-center dark:bg-white/5">
              <p className="text-sm font-bold text-[#06301C] dark:text-white">
                You haven&apos;t created any events yet.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-white/60">
                Create your first event to start selling tickets and receiving payment updates.
              </p>
              <Link
                href="/organizer/create"
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[#06301C] px-5 text-xs font-bold text-white"
              >
                <Plus size={14} />
                Create event
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E6EFE9] bg-[#F7FAF8] p-4 dark:border-white/10 dark:bg-white/5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-[#06301C] dark:text-white">
                        {ev.title}
                      </h3>
                      <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-bold text-[#06301C]">
                        {formatNaira(ev.revenue)}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin size={13} className="text-[#0FA958]" />
                      {ev.location || "Venue TBA"}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <CalendarDays size={13} className="text-[#0FA958]" />
                      {new Intl.DateTimeFormat("en-NG", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Africa/Lagos",
                      }).format(new Date(ev.startsAt))}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EFEA] pt-3 dark:border-white/10">
                    <span className="text-xs font-semibold text-slate-600 dark:text-white/75">
                      {ev.ticketsSold} tickets sold
                    </span>
                    <div className="flex gap-2">
                      <Link
                        href={`/events/${ev.id}`}
                        className="rounded-full border border-[#DCE8E0] bg-white px-3 py-1 text-[11px] font-bold text-[#06301C]"
                      >
                        View
                      </Link>
                      <Link
                        href={`/events/${ev.id}/checkout`}
                        className="rounded-full bg-[#06301C] px-3 py-1 text-[11px] font-bold text-white"
                      >
                        Checkout
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : tab === "INSIGHTS" ? (
        <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-[#0FA958]" />
            <h2 className="text-lg font-extrabold text-[#06301C] dark:text-white">
              Event Performance Insights
            </h2>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#F7FAF8] p-4 dark:bg-white/5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Ticket size={14} className="text-[#0FA958]" />
                Avg. Ticket Price
              </p>
              <p className="mt-2 text-xl font-extrabold text-[#06301C] dark:text-white">
                {ticketsSold > 0 ? formatNaira(totalRevenue / ticketsSold) : "₦0"}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7FAF8] p-4 dark:bg-white/5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Users size={14} className="text-[#0FA958]" />
                Conversion Alerts
              </p>
              <p className="mt-2 text-xl font-extrabold text-[#06301C] dark:text-white">
                {alerts.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7FAF8] p-4 dark:bg-white/5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Wallet size={14} className="text-[#0FA958]" />
                Paid / Pending Payouts
              </p>
              <p className="mt-2 text-xl font-extrabold text-[#06301C] dark:text-white">
                {formatNaira(totalWithdrawn)}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column */}
          <div className="space-y-6 lg:col-span-6">
            {/* CURRENT EVENT */}
            <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#0FA958]">
                Current Event
              </p>
              {currentEvent ? (
                <div className="mt-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-extrabold text-[#06301C] dark:text-white">
                      {currentEvent.title}
                    </h2>
                    <p className="mt-1 truncate text-xs text-slate-500 dark:text-white/60">
                      {currentEvent.ticketsSold} tickets sold · {formatNaira(currentEvent.revenue)}
                    </p>
                  </div>
                  <Link
                    href={`/events/${currentEvent.id}`}
                    className="shrink-0 rounded-full bg-[#E8F5E9] px-4 py-2 text-xs font-bold text-[#06301C]"
                  >
                    Open
                  </Link>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-white/60">
                  No events created yet. Click &ldquo;+ Create event&rdquo; above to get started.
                </p>
              )}
            </section>

            {/* Available Balance */}
            <section className="rounded-3xl bg-[#06301C] p-6 text-white shadow-sm">
              <p className="text-xs font-semibold text-[#9BE0B4]">Available balance</p>
              <p className="mt-2 text-3xl font-extrabold tracking-tight">
                {formatNaira(availableBalance)}
              </p>
              <div className="mt-4 flex flex-wrap gap-6 border-t border-white/15 pt-4 text-xs">
                <div>
                  <p className="text-white/60">Total earned</p>
                  <p className="font-bold">{formatNaira(totalRevenue)}</p>
                </div>
                <div>
                  <p className="text-white/60">Withdrawn · Paid</p>
                  <p className="font-bold">{formatNaira(totalWithdrawn)}</p>
                </div>
                <div>
                  <p className="text-white/60">Pending clearance</p>
                  <p className="font-bold">{formatNaira(pendingClearance)}</p>
                </div>
              </div>
            </section>

            {/* Website payment alerts */}
            <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a]">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#06301C] dark:text-white">
                  <BellRing size={15} className="text-[#0FA958]" />
                  Recent payments
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[10px] font-bold text-[#06301C]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0FA958]" />
                  Auto-refreshing
                </span>
              </div>

              {alerts.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-[#F7FAF8] p-4 text-xs text-slate-500 dark:bg-white/5 dark:text-white/60">
                  Waiting for ticket payments. This list refreshes securely every 15 seconds.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {alerts.map((alert) => (
                    <li
                      key={alert.id}
                      className="flex items-center justify-between rounded-2xl bg-[#F7FAF8] px-4 py-3 text-xs dark:bg-white/5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#06301C] dark:text-white">
                          {alert.attendeeName} · {formatNaira(alert.amount)}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {alert.eventTitle} ·{" "}
                          {alert.paymentChannel === "bank_transfer"
                            ? "Paystack Transfer"
                            : alert.paymentChannel === "bank"
                              ? "Pay with Bank"
                            : alert.paymentChannel === "ussd"
                                ? "USSD"
                                : alert.paymentMethod === "BANK_TRANSFER"
                                  ? "Manual transfer"
                                  : "Card"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#E8F5E9] px-2.5 py-1 text-[10px] font-bold text-[#06301C]">
                        Confirmed
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {currentEvent?.hasPaidTickets && (
                <Link
                  href={`/events/${currentEvent.id}/checkout`}
                  className="mt-4 flex h-10 w-full items-center justify-center rounded-full border border-[#DCE8E0] bg-[#F7FAF8] text-xs font-bold text-[#06301C] transition hover:bg-[#E8F5E9] dark:border-white/10 dark:bg-white/5 dark:text-white"
                >
                  Open Paystack checkout
                </Link>
              )}
            </section>
          </div>

          <WithdrawalPanel availableBalance={availableBalance} payoutAccount={payoutAccount} pendingPayout={pendingPayout} withdrawAmount={withdrawAmount} setWithdrawAmount={setWithdrawAmount} withdrawing={withdrawing} withdrawError={withdrawError} withdrawSuccess={withdrawSuccess} handleWithdraw={handleWithdraw} editingAccount={editingAccount} openAccountEditor={openAccountEditor} banks={banks} bankCode={bankCode} setBankCode={setBankCode} newAccountNumber={newAccountNumber} setNewAccountNumber={updatePayoutAccountNumber} verifiedAccountName={verifiedAccountName} verifiedBankName={verifiedBankName} verifyingAccount={verifyingAccount} savingAccount={savingAccount} accountError={accountError} accountNotice={accountNotice} closeAccountEditor={closeAccountEditor} verifyPayoutAccount={verifyPayoutAccount} savePayoutAccount={savePayoutAccount} confirmCancel={confirmCancel} setConfirmCancel={setConfirmCancel} cancellingPayout={cancellingPayout} cancelPendingPayout={cancelPendingPayout} />
        </div>
      )}
    </div>
  );
}
