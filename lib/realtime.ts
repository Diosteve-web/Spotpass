import axios from "axios";

/**
 * Broadcasts a real-time WebSocket event via Supabase Realtime REST API.
 * Clients subscribed to `supabase.channel(topic)` receive it immediately.
 */
export async function broadcastRealtime(
  topic: string,
  event: string,
  payload: Record<string, unknown>,
) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !apiKey) return;

  try {
    await axios.post(
      `${supabaseUrl.replace(/\/$/, "")}/realtime/v1/api/broadcast`,
      {
        messages: [{ topic, event, payload }],
      },
      {
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        timeout: 4000,
      },
    );
  } catch (error) {
    console.warn("Supabase Realtime broadcast skipped.", {
      topic,
      event,
      error: error instanceof Error ? error.message : "UnknownError",
    });
  }
}
