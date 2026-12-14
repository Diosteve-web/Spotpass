import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export async function getAuthenticatedAppUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user?.id || !user.email) return null;

  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email.split("@")[0];

  return prisma.user.upsert({
    where: { supabaseId: user.id },
    update: { email: user.email, name },
    create: { supabaseId: user.id, email: user.email, name },
  });
}

export function canManageEvents(role: string) {
  return role === "STUDENT" || role === "ORGANIZER" || role === "ADMIN";
}
