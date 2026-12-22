import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import TicketScanner from "@/components/TicketScanner";
import { getAuthenticatedAppUser } from "@/lib/server/app-user";

export default function ScanPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <Suspense
          fallback={<div role="status" className="rounded-3xl bg-white p-6 text-sm dark:bg-[#10251a]">Loading ticket scanner...</div>}
        >
          <ScanContent />
        </Suspense>
      </main>
    </div>
  );
}

async function ScanContent() {
  await connection();
  const user = await getAuthenticatedAppUser();
  if (!user) redirect("/login?next=/scan");

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0FA958]">Organizer tools</p>
      <h1 className="mt-1 text-3xl font-extrabold">Ticket check-in</h1>
      <p className="mb-5 mt-2 text-sm text-slate-600 dark:text-white/65">
        Scan a ticket from an event you organize, or enter its code manually.
      </p>
      <TicketScanner />
    </>
  );
}
