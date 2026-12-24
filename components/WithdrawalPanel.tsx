"use client";

import type { FormEvent } from "react";
import { CheckCircle2, Clock3, Landmark, LoaderCircle, ShieldCheck } from "lucide-react";
import type { DashboardPayoutAccount, DashboardPendingPayout } from "@/components/OrganizerDashboardClient";

type BankOption = { name: string; code: string };

type WithdrawalPanelProps = {
  availableBalance: number;
  payoutAccount: DashboardPayoutAccount;
  pendingPayout: DashboardPendingPayout;
  withdrawAmount: string;
  setWithdrawAmount: (value: string) => void;
  withdrawing: boolean;
  withdrawError: string;
  withdrawSuccess: string;
  handleWithdraw: (event: FormEvent<HTMLFormElement>) => void;
  editingAccount: boolean;
  openAccountEditor: () => void;
  banks: BankOption[];
  bankCode: string;
  setBankCode: (value: string) => void;
  newAccountNumber: string;
  setNewAccountNumber: (value: string) => void;
  verifiedAccountName: string;
  verifiedBankName: string;
  verifyingAccount: boolean;
  savingAccount: boolean;
  accountError: string;
  accountNotice: string;
  closeAccountEditor: () => void;
  verifyPayoutAccount: () => void;
  savePayoutAccount: () => void;
  confirmCancel: boolean;
  setConfirmCancel: (value: boolean) => void;
  cancellingPayout: boolean;
  cancelPendingPayout: () => void;
};

function formatNaira(value: number) {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(value)}`;
}

export default function WithdrawalPanel(props: WithdrawalPanelProps) {
  const {
    availableBalance, payoutAccount, pendingPayout, withdrawAmount, setWithdrawAmount,
    withdrawing, withdrawError, withdrawSuccess, handleWithdraw, editingAccount,
    openAccountEditor, banks, bankCode, setBankCode, newAccountNumber, setNewAccountNumber,
    verifiedAccountName, verifiedBankName, verifyingAccount, savingAccount, accountError,
    accountNotice, closeAccountEditor, verifyPayoutAccount, savePayoutAccount,
    confirmCancel, setConfirmCancel, cancellingPayout, cancelPendingPayout,
  } = props;
  const amountValue = Number(withdrawAmount) || 0;
  const amountError = amountValue > 0 && amountValue < 1000
    ? "Minimum withdrawal is ₦1,000."
    : amountValue > availableBalance
      ? "Enter an amount within your available balance."
      : "";

  return (
    <div className="space-y-4 lg:col-span-6">
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#0FA958]">Payout destination</p><h2 className="mt-1 text-base font-extrabold text-[#06301C] dark:text-white">Verified account</h2></div>
          <button type="button" onClick={openAccountEditor} className="rounded-full border border-[#DCE8E0] px-3 py-1.5 text-xs font-bold text-[#06301C] hover:bg-[#F3FAF5] dark:border-white/10 dark:text-white">{payoutAccount ? "Change account" : "Add account"}</button>
        </div>
        {payoutAccount ? (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#F3FAF5] p-4 dark:bg-white/5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#0FA958] dark:bg-white/10"><Landmark size={20} /></div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[#06301C] dark:text-white">{payoutAccount.accountName}</p><p className="mt-0.5 truncate text-xs text-slate-500 dark:text-white/60">{payoutAccount.bankName} · {payoutAccount.accountNumberMasked}</p></div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E2F5E8] px-2 py-1 text-[10px] font-bold text-[#126B3A]"><ShieldCheck size={12} /> Verified</span>
          </div>
        ) : <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-5 text-amber-900">Add and verify a Nigerian bank account before requesting a withdrawal.</p>}

        {editingAccount && <div className="mt-4 space-y-3 rounded-2xl border border-[#DCE8E0] p-4 dark:border-white/10">
          <p className="text-xs font-bold text-[#06301C] dark:text-white">Change payout account</p>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-white/70">Bank
            <select value={bankCode} onChange={(event) => { setBankCode(event.target.value); setNewAccountNumber(""); }} className="mt-1.5 h-10 w-full rounded-xl border border-[#DCE8E0] bg-white px-3 text-sm text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white"><option value="">Choose a Nigerian bank</option>{banks.map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select>
          </label>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-white/70">Account number
            <input value={newAccountNumber} inputMode="numeric" maxLength={10} onChange={(event) => setNewAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit account number" className="mt-1.5 h-10 w-full rounded-xl border border-[#DCE8E0] bg-white px-3 text-sm text-[#06301C] outline-none focus:border-[#0FA958] dark:border-white/10 dark:bg-[#0B1B12] dark:text-white" />
          </label>
          {verifiedAccountName && <p className="rounded-xl bg-[#E8F5E9] px-3 py-2 text-xs font-semibold text-[#126B3A]">Verified: {verifiedAccountName} · {verifiedBankName}</p>}
          {accountError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{accountError}</p>}
          <div className="flex flex-wrap gap-2"><button type="button" onClick={verifyPayoutAccount} disabled={verifyingAccount || newAccountNumber.length !== 10 || !bankCode} className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-[#06301C] px-4 text-xs font-bold text-white disabled:opacity-50">{verifyingAccount && <LoaderCircle size={13} className="animate-spin" />}Verify account</button>
            {verifiedAccountName && <button type="button" onClick={savePayoutAccount} disabled={savingAccount} className="h-9 rounded-full bg-[#0FA958] px-4 text-xs font-bold text-white disabled:opacity-50">{savingAccount ? "Saving…" : "Save verified account"}</button>}
            <button type="button" onClick={closeAccountEditor} className="h-9 rounded-full px-3 text-xs font-bold text-slate-500">Cancel</button>
          </div>
        </div>}
        {accountNotice && <p role="status" className="mt-3 text-xs font-semibold text-[#126B3A]">{accountNotice}</p>}
      </section>

      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#10251a] sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#0FA958]">Withdrawals</p><h2 className="mt-1 text-lg font-extrabold text-[#06301C] dark:text-white">Withdraw funds</h2></div><span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-bold text-[#06301C]">{formatNaira(availableBalance)} available</span></div>
        {pendingPayout ? <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <div className="flex items-center gap-2"><Clock3 size={17} /><p className="text-sm font-extrabold">{pendingPayout.status === "PROCESSING" ? "Withdrawal processing" : "Withdrawal request pending"}</p></div>
          <p className="mt-2 text-xs leading-5">{formatNaira(pendingPayout.amount)} to {pendingPayout.bankName} · {pendingPayout.accountNumberMasked}</p><p className="mt-1 text-xs leading-5">A Spotpass reviewer will check this request. Bank arrival time depends on review and your bank.</p>
          {pendingPayout.status === "PENDING" && <button type="button" onClick={() => setConfirmCancel(true)} className="mt-3 rounded-full border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-950">Cancel request</button>}
        </div> : <>
          {!payoutAccount && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-5 text-amber-900">Your withdrawal form will be available after you add and verify a payout account.</p>}
          {availableBalance < 1000 && <div className="mt-4 rounded-2xl bg-[#F3FAF5] p-4 text-xs leading-5 text-slate-600 dark:bg-white/5 dark:text-white/70"><p className="font-bold text-[#06301C] dark:text-white">{availableBalance === 0 ? "Nothing available to withdraw yet" : "Balance is below the ₦1,000 minimum"}</p><p className="mt-1">Available funds update after paid ticket payments are confirmed and any pending withdrawal is cleared.</p></div>}
          <form onSubmit={handleWithdraw} className="mt-4 space-y-3">
            <label className="block text-xs font-bold text-slate-600 dark:text-white/75">Amount to withdraw<div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#DCE8E0] bg-[#F7FAF8] px-3 dark:border-white/10 dark:bg-white/5"><span className="font-bold text-slate-500">₦</span><input type="number" inputMode="decimal" min={1000} max={availableBalance} step="0.01" value={withdrawAmount} onChange={(event) => setWithdrawAmount(event.target.value)} placeholder="0.00" disabled={!payoutAccount || availableBalance < 1000} className="h-11 min-w-0 flex-1 bg-transparent text-sm tabular-nums text-[#06301C] outline-none disabled:cursor-not-allowed dark:text-white" /><button type="button" onClick={() => setWithdrawAmount(String(availableBalance))} disabled={!payoutAccount || availableBalance < 1000} className="rounded-full bg-[#E8F5E9] px-3 py-1.5 text-xs font-bold text-[#06301C] disabled:opacity-50">Max</button></div></label>
            {amountError && <p className="text-[11px] font-semibold text-red-700" role="status">{amountError}</p>}
            <div className="space-y-1.5 rounded-xl bg-[#F7FAF8] p-3 text-xs dark:bg-white/5"><div className="flex justify-between"><span className="text-slate-500 dark:text-white/60">Withdrawal amount</span><span className="font-semibold tabular-nums">{formatNaira(Number(withdrawAmount) || 0)}</span></div><div className="flex justify-between"><span className="text-slate-500 dark:text-white/60">Spotpass processing fee</span><span className="font-semibold tabular-nums">{formatNaira(0)}</span></div><div className="flex justify-between border-t border-[#DCE8E0] pt-1.5 font-bold dark:border-white/10"><span>You’ll receive</span><span className="tabular-nums">{formatNaira(Number(withdrawAmount) || 0)}</span></div></div>
            <p className="text-[11px] leading-5 text-slate-500 dark:text-white/60">Spotpass does not deduct a processing fee. Your bank may apply its own charges. Withdrawals are manually reviewed; arrival time depends on review and your bank.</p>
            {withdrawError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{withdrawError}</p>}{withdrawSuccess && <p role="status" className="flex items-center gap-2 rounded-xl bg-[#E8F5E9] px-3 py-2 text-xs font-semibold text-[#126B3A]"><CheckCircle2 size={14} />{withdrawSuccess}</p>}
            <button type="submit" disabled={withdrawing || !payoutAccount || availableBalance < 1000 || Number(withdrawAmount) < 1000 || Number(withdrawAmount) > availableBalance} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-sm font-bold text-white transition hover:bg-[#0A4429] disabled:cursor-not-allowed disabled:opacity-50">{withdrawing && <LoaderCircle size={15} className="animate-spin" />}Request withdrawal</button>
          </form>
        </>}
      </section>

      {confirmCancel && pendingPayout && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><div role="dialog" aria-modal="true" aria-labelledby="cancel-payout-title" className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-[#10251a]"><h3 id="cancel-payout-title" className="text-base font-extrabold text-[#06301C] dark:text-white">Cancel this withdrawal?</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-white/70">{formatNaira(pendingPayout.amount)} will return to your available balance. You can submit another request afterward.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirmCancel(false)} disabled={cancellingPayout} className="h-10 rounded-full px-4 text-xs font-bold text-slate-600">Keep request</button><button type="button" onClick={cancelPendingPayout} disabled={cancellingPayout} className="inline-flex h-10 items-center gap-2 rounded-full bg-red-700 px-4 text-xs font-bold text-white disabled:opacity-50">{cancellingPayout && <LoaderCircle size={13} className="animate-spin" />}Cancel request</button></div></div></div>}
    </div>
  );
}
