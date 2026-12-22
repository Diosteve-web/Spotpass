import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export async function POST(request: Request) {
  const user = await getAuthenticatedAppUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to withdraw funds." }, { status: 401 });
  }

  const limit = await consumeRateLimit(`payout-request:${user.id}`, 5, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payout requests. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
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
  if (!bankName || !/^\d{10}$/.test(accountNumber)) {
    return NextResponse.json(
      { error: "Enter a bank name and a 10-digit account number." },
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

    const earnedRows = await tx.$queryRaw<Array<{ sum: string | number | null }>>`
      SELECT COALESCE(SUM(o."total" - o."serviceFee"), 0) AS sum
      FROM "Order" o
      INNER JOIN "Event" e ON e."id" = o."eventId"
      WHERE e."organizerId" = ${user.id}::uuid AND o."status" = 'PAID'
    `;
    const withdrawnAgg = await tx.payout.aggregate({
      where: { organizerId: user.id, status: { not: "FAILED" } },
      _sum: { amount: true },
    });
    const totalEarned = Number(earnedRows[0]?.sum ?? 0);
    const totalWithdrawn = Number(withdrawnAgg._sum.amount ?? 0);
    const available = Math.max(0, totalEarned - totalWithdrawn);

    if (amount > available) {
      return { error: `Insufficient balance. Available: ₦${available.toLocaleString("en-NG")}.` };
    }

    const payout = await tx.payout.create({
      data: {
        organizerId: user.id,
        amount,
        bankName,
        accountNumber,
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
      accountNumber: result.payout.accountNumber,
      status: result.payout.status,
      createdAt: result.payout.createdAt.toISOString(),
    },
    available: result.available,
  });
}
