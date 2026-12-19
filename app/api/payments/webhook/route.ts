import { POST as handlePaystackWebhook } from "./paystack/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handlePaystackWebhook(request);
}
