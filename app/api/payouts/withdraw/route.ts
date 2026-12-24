import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to withdraw funds." }, { status: 401 });
  }
  if (!canManageEvents(user.role)) return NextResponse.json({ error: "Only organizers can withdraw event funds." }, { status: 403 });

  const limit = await consumeRateLimit(`payout-request:${user.id}`, 5, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payout requests. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: { amount?: unknown };
  try {
    body = (await request.json()) as { amount?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const amount = Number(body.amount);

  if (!Number.isFinite(amount) || amount < 1000) {
    return NextResponse.json(
      { error: "Minimum withdrawal amount is ₦1,000." },
      { status: 400 },
    );
  }
  if (Math.round(amount * 100) !== amount * 100) {
    return NextResponse.json({ error: "Amount can have at most two decimal places." }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    // Serialize balance checks for this organizer so concurrent requests cannot
    // reserve the same available funds twice.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`;

    const account = await tx.payoutAccount.findUnique({ where: { organizerId: user.id } });
    if (!account) return { error: "Add and verify a payout account before withdrawing." };
    const activeRequest = await tx.payout.findFirst({
      where: { organizerId: user.id, status: { in: ["PENDING", "PROCESSING"] } },
      select: { id: true },
    });
    if (activeRequest) return { error: "You already have a pending withdrawal request." };

    const earnedRows = await tx.$queryRaw<Array<{ sum: string | number | null }>>`
      SELECT COALESCE(SUM(o."total" - o."serviceFee"), 0) AS sum
      FROM "Order" o
      INNER JOIN "Event" e ON e."id" = o."eventId"
      WHERE e."organizerId" = ${user.id}::uuid AND o."status" = 'PAID'
    `;
    const [withdrawnAgg, pendingAgg] = await Promise.all([
      tx.payout.aggregate({
      where: { organizerId: user.id, status: "PAID" },
      _sum: { amount: true },
      }),
      tx.payout.aggregate({
        where: { organizerId: user.id, status: { in: ["PENDING", "PROCESSING"] } },
        _sum: { amount: true },
      }),
    ]);
    const totalEarned = Number(earnedRows[0]?.sum ?? 0);
    const totalWithdrawn = Number(withdrawnAgg._sum.amount ?? 0);
    const pendingAmount = Number(pendingAgg._sum.amount ?? 0);
    const available = Math.max(0, totalEarned - totalWithdrawn - pendingAmount);

    if (amount > available) {
      return { error: `Insufficient balance. Available: ₦${available.toLocaleString("en-NG")}.` };
    }

    const payout = await tx.payout.create({
      data: {
        organizerId: user.id,
        amount,
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        status: "PENDING",
      },
    });
    return { payout, available: Math.max(0, available - amount) };
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    payout: {
      id: result.payout.id,
      amount: Number(result.payout.amount),
      bankName: result.payout.bankName,
      accountNumberMasked: `${"•".repeat(Math.max(0, result.payout.accountNumber.length - 4))}${result.payout.accountNumber.slice(-4)}`,
      status: result.payout.status,
      createdAt: result.payout.createdAt.toISOString(),
    },
    available: result.available,
  });
}
