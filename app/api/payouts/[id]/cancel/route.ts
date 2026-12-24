import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";
import { prisma } from "@/lib/prisma";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedAppUser();
  if (!user) return NextResponse.json({ error: "Sign in to cancel a withdrawal." }, { status: 401 });
  if (!canManageEvents(user.role)) return NextResponse.json({ error: "Only organizers can cancel withdrawals." }, { status: 403 });
  const limit = await consumeRateLimit(`payout-cancel:${user.id}`, 5, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Please wait before trying again." }, { status: 429 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Withdrawal request not found." }, { status: 404 });

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`;
    const updated = await tx.payout.updateMany({
      where: { id, organizerId: user.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    return updated.count;
  });

  if (!result) return NextResponse.json({ error: "This request can no longer be cancelled." }, { status: 409 });
  return NextResponse.json({ status: "CANCELLED", message: "Withdrawal request cancelled." });
}
