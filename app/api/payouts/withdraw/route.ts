import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to withdraw funds." }, { status: 401 });
  }

  let body: { amount?: unknown; bankName?: unknown; accountNumber?: unknown };
  try {
    body = (await request.json()) as {
      amount?: unknown;
      bankName?: unknown;
      accountNumber?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const amount = Number(body.amount);
  const bankName = typeof body.bankName === "string" ? body.bankName.trim() : "";
  const accountNumber =
    typeof body.accountNumber === "string" ? body.accountNumber.trim() : "";

  if (!Number.isFinite(amount) || amount < 1000) {
    return NextResponse.json(
      { error: "Minimum withdrawal amount is ₦1,000." },
      { status: 400 },
    );
  }
  if (!bankName || accountNumber.length < 6) {
    return NextResponse.json(
      { error: "Enter a valid bank name and account number." },
      { status: 400 },
    );
  }

  const [earnedAgg, withdrawnAgg] = await Promise.all([
    prisma.order.aggregate({
      where: { event: { organizerId: user.id }, status: "PAID" },
      _sum: { total: true },
    }),
    prisma.payout
      ? prisma.payout.aggregate({
          where: { organizerId: user.id, status: { not: "FAILED" } },
          _sum: { amount: true },
        })
      : prisma
          .$queryRaw<Array<{ sum: string | number | null }>>`
            SELECT COALESCE(SUM("amount"), 0) AS sum
            FROM "Payout"
            WHERE "organizerId" = ${user.id}::uuid AND "status" <> 'FAILED'
          `
          .then((rows) => ({ _sum: { amount: rows[0]?.sum ?? 0 } }))
          .catch(() => ({ _sum: { amount: 0 } })),
  ]);

  const totalEarned = Number(earnedAgg._sum.total ?? 0);
  const totalWithdrawn = Number(withdrawnAgg._sum.amount ?? 0);
  const available = Math.max(0, totalEarned - totalWithdrawn);

  if (amount > available) {
    return NextResponse.json(
      { error: `Insufficient balance. Available: ₦${available.toLocaleString("en-NG")}.` },
      { status: 400 },
    );
  }

  const payout = await prisma.payout.create({
    data: {
      organizerId: user.id,
      amount,
      bankName,
      accountNumber,
      status: "PAID",
    },
  });

  return NextResponse.json({
    payout: {
      id: payout.id,
      amount: Number(payout.amount),
      bankName: payout.bankName,
      accountNumber: payout.accountNumber,
      status: payout.status,
      createdAt: payout.createdAt.toISOString(),
    },
    available: Math.max(0, available - amount),
  });
}
