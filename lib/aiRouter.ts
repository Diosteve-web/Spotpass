import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { callCloudflareAI } from "@/lib/cloudflareAI";

export type PreferredAIProvider = "groq" | "openai";

const REQUEST_TIMEOUT_MS = 20_000;

export class AiUnavailableError extends Error {
  constructor() {
    super("AI is temporarily unavailable. Please try again shortly.");
    this.name = "AiUnavailableError";
  }
}

function getPrimaryClient(provider: PreferredAIProvider) {
  if (provider === "groq") {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("Groq is not configured.");
    return {
      client: new OpenAI({
        apiKey,
        baseURL: "https://api.groq.com/openai/v1",
        maxRetries: 0,
        timeout: REQUEST_TIMEOUT_MS,
      }),
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
    };
  }

  const apiKey = process.env.OPENAI_API_KEY || process.env.OPENAI_AI;
  if (!apiKey) throw new Error("OpenAI is not configured.");
  return {
    client: new OpenAI({
      apiKey,
      maxRetries: 0,
      timeout: REQUEST_TIMEOUT_MS,
    }),
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
  };
}

async function callPrimaryAI(
  provider: PreferredAIProvider,
  messages: ChatCompletionMessageParam[],
) {
  const { client, model } = getPrimaryClient(provider);
  const response = await client.chat.completions.create({ model, messages });
  const text = response.choices[0]?.message?.content?.trim();
  if (!text) throw new Error(`${provider} returned an empty response.`);
  return text;
}

function errorName(error: unknown) {
  return error instanceof Error ? error.name : "UnknownError";
}

export async function askAI({
  messages,
  preferredProvider,
}: {
  messages: ChatCompletionMessageParam[];
  preferredProvider?: PreferredAIProvider;
}): Promise<string> {
  if (messages.length === 0) throw new Error("AI messages are required.");

  const configuredProvider = process.env.AI_PROVIDER?.trim().toLowerCase();
  const provider =
    preferredProvider || (configuredProvider === "openai" ? "openai" : "groq");

  try {
    return await callPrimaryAI(provider, messages);
  } catch (primaryError) {
    console.warn(`Primary AI provider ${provider} failed; trying Cloudflare Workers AI.`, {
      error: errorName(primaryError),
    });
  }

  try {
    return await callCloudflareAI({ messages });
  } catch (fallbackError) {
    console.error("Cloudflare Workers AI fallback failed.", {
      error: errorName(fallbackError),
    });
    throw new AiUnavailableError();
  }
}
