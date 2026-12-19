import { POST as handlePaystackWebhook } from "./paystack/route";

export async function POST(request: Request) {
  return handlePaystackWebhook(request);
}
