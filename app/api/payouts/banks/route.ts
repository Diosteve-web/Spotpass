import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";
import { canManageEvents, getAuthenticatedAppUser } from "@/lib/server/app-user";
import { getNigerianBanks } from "@/lib/server/paystack-banks";

export async function GET() {
  const user = await getAuthenticatedAppUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage a payout account." }, { status: 401 });
  if (!canManageEvents(user.role)) return NextResponse.json({ error: "Only organizers can manage payout accounts." }, { status: 403 });
  const limit = await consumeRateLimit(`payout-banks:${user.id}`, 20, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Please wait before requesting the bank list again." }, { status: 429 });
  try {
    return NextResponse.json({ banks: await getNigerianBanks() });
  } catch (error) {
    console.error("Paystack bank list failed.", error);
    return NextResponse.json({ error: "Could not load banks right now. Try again shortly." }, { status: 503 });
  }
}
