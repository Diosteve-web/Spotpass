import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

const DEFAULT_CLOUDFLARE_MODEL = "@cf/meta/llama-3.1-8b-instruct";
const REQUEST_TIMEOUT_MS = 20_000;

let client: OpenAI | undefined;

function getClient() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) {
    throw new Error("Cloudflare Workers AI is not configured.");
  }

  if (!client) {
    client = new OpenAI({
      apiKey: apiToken,
      baseURL: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1`,
      maxRetries: 0,
      timeout: REQUEST_TIMEOUT_MS,
    });
  }

  return client;
}

export async function callCloudflareAI({
  model = process.env.CLOUDFLARE_AI_MODEL || DEFAULT_CLOUDFLARE_MODEL,
  messages,
}: {
  model?: string;
  messages: ChatCompletionMessageParam[];
}): Promise<string> {
  const response = await getClient().chat.completions.create({ model, messages });
  const text = response.choices[0]?.message?.content?.trim();
  if (!text) throw new Error("Cloudflare Workers AI returned an empty response.");
  return text;
}
