import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";
import { getNigerianBanks, resolveNigerianAccount } from "@/lib/server/paystack-banks";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify a payout account." }, { status: 401 });
  if (!canManageEvents(user.role)) return NextResponse.json({ error: "Only organizers can manage payout accounts." }, { status: 403 });
  const limit = await consumeRateLimit(`payout-account-verify:${user.id}`, 8, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many account checks. Wait a moment and try again." }, { status: 429 });

  let body: { bankCode?: unknown; accountNumber?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const bankCode = typeof body.bankCode === "string" ? body.bankCode.trim() : "";
  const accountNumber = typeof body.accountNumber === "string" ? body.accountNumber.trim() : "";
  if (!/^[\w-]{2,32}$/.test(bankCode) || !/^\d{10}$/.test(accountNumber)) {
    return NextResponse.json({ error: "Choose a bank and enter its 10-digit account number." }, { status: 400 });
  }

  try {
    const banks = await getNigerianBanks();
    const bank = banks.find((item) => item.code === bankCode);
    if (!bank) return NextResponse.json({ error: "Choose a bank from the Nigerian bank list." }, { status: 400 });
    const account = await resolveNigerianAccount(accountNumber, bankCode);
    return NextResponse.json({ bankName: bank.name, bankCode, accountName: account.accountName });
  } catch (error) {
    console.error("Payout account verification failed.", error);
    return NextResponse.json({ error: "We could not verify that account. Check the number and bank, then try again." }, { status: 400 });
  }
}
