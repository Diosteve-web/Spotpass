import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

function isTransientDatabaseConnectionError(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  const message = error instanceof Error ? error.message : String(error);

  return (
    [
      "P1001",
      "P1017",
      "P2024",
      "ECONNRESET",
      "ETIMEDOUT",
      "ECONNREFUSED",
      "08006",
      "57P01",
    ].includes(code) ||
    /connection terminated due to connection timeout|timed out fetching a new connection|connection reset|server closed the connection/i.test(
      message,
    )
  );
}

export async function getAuthenticatedAppUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  const supabaseId = user?.id;
  const email = user?.email;
  if (error || !supabaseId || !email) return null;

  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    email.split("@")[0];

  const upsertUser = () =>
    prisma.user.upsert({
      where: { supabaseId },
      update: { email, name },
      create: { supabaseId, email, name },
    });

  try {
    return await upsertUser();
  } catch (error) {
    if (!isTransientDatabaseConnectionError(error)) throw error;

    // A suspended Neon compute or brief network interruption can drop the first
    // connection attempt. Retry the idempotent upsert once after the pool resets.
    await new Promise((resolve) => setTimeout(resolve, 500));
    return upsertUser();
  }
}

export function canManageEvents(role: string) {
  return role === "STUDENT" || role === "ORGANIZER" || role === "ADMIN";
}

export function canViewEvent(isPublic: boolean, organizerId: string, userId?: string) {
  return isPublic || (Boolean(userId) && organizerId === userId);
}
