import { Suspense } from "react";
import PaystackCallbackClient from "@/components/PaystackCallbackClient";
import Navbar from "@/components/Navbar";

function CallbackLoading() {
  return (
    <div className="rounded-3xl border border-gray-100 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-white/10 dark:bg-[#10251a] dark:text-white/60">
      Checking your payment...
    </div>
  );
}

export default function PaymentCallbackPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <Suspense fallback={<CallbackLoading />}>
          <PaystackCallbackClient />
        </Suspense>
      </main>
    </div>
  );
}
