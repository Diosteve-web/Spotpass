import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";
import { getNigerianBanks, maskAccountNumber, resolveNigerianAccount } from "@/lib/server/paystack-banks";
import { prisma } from "@/lib/prisma";

function responseAccount(account: { bankName: string; accountName: string; accountNumber: string; verifiedAt: Date } | null) {
  return account ? {
    bankName: account.bankName,
    accountName: account.accountName,
    accountNumberMasked: maskAccountNumber(account.accountNumber),
    verifiedAt: account.verifiedAt.toISOString(),
  } : null;
}

export async function GET() {
  const user = await getAuthenticatedAppUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your payout account." }, { status: 401 });
  if (!canManageEvents(user.role)) return NextResponse.json({ error: "Only organizers can manage payout accounts." }, { status: 403 });
  const account = await prisma.payoutAccount.findUnique({ where: { organizerId: user.id } });
  return NextResponse.json({ account: responseAccount(account) });
}

export async function PUT(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) return NextResponse.json({ error: "Sign in to save a payout account." }, { status: 401 });
  if (!canManageEvents(user.role)) return NextResponse.json({ error: "Only organizers can manage payout accounts." }, { status: 403 });
  const limit = await consumeRateLimit(`payout-account-save:${user.id}`, 5, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many account updates. Wait a moment and try again." }, { status: 429 });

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
    const verified = await resolveNigerianAccount(accountNumber, bankCode);
    const account = await prisma.payoutAccount.upsert({
      where: { organizerId: user.id },
      create: {
        organizerId: user.id,
        bankCode,
        bankName: bank.name,
        accountNumber: verified.accountNumber,
        accountName: verified.accountName,
        verifiedAt: new Date(),
      },
      update: {
        bankCode,
        bankName: bank.name,
        accountNumber: verified.accountNumber,
        accountName: verified.accountName,
        verifiedAt: new Date(),
      },
    });
    return NextResponse.json({ account: responseAccount(account), message: "Payout account updated." });
  } catch (error) {
    console.error("Saving verified payout account failed.", error);
    return NextResponse.json({ error: "Could not verify or save this account. Check the details and try again." }, { status: 400 });
  }
}
