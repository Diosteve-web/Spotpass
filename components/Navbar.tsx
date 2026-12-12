"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Moon, Sun, Menu } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export default function Navbar() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  const handleProtectedRoute = (path: string) => {
    router.push(user ? path : "/login");
  };

  const name =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "Guest";

  return (
    <header className="sticky top-0 z-50 mx-auto w-full max-w-[1180px] px-4 pt-3">
      <nav className="flex h-16 items-center justify-between rounded-t-[18px] border-b border-slate-100 bg-white px-5 shadow-[0_8px_30px_rgba(15,35,24,0.06)]">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#06301C] text-sm font-black text-white">
            S
          </span>
          <span className="text-sm font-bold text-[#06301C]">Spotpass</span>
        </Link>

        <div className="hidden items-center gap-5 text-xs font-semibold text-slate-600 md:flex">
          <Link href="/" className="text-[#06301C]">Home</Link>
          <Link href="/events" className="hover:text-[#06301C]">Explore</Link>
          <button onClick={() => handleProtectedRoute("/my-events")}>My Events</button>
          <button onClick={() => handleProtectedRoute("/events/1/chat")}>Live Chat</button>
          <button onClick={() => handleProtectedRoute("/directions")}>Directions</button>
          <button onClick={() => handleProtectedRoute("/scan")}>Scan</button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleProtectedRoute("/organizer/create")}
            className="hidden h-9 items-center rounded-full bg-[#06301C] px-4 text-xs font-bold text-white sm:flex"
          >
            Create event
          </button>
          <button
            type="button"
            onClick={() => setDark((current) => !current)}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {user ? (
            <div className="flex h-9 items-center gap-2 rounded-full bg-[#EAF5ED] px-2 pr-3 text-xs font-bold text-[#06301C]">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#06301C] text-[10px] text-white">
                {name.charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:inline">Hi {name.split(" ")[0]}</span>
            </div>
          ) : (
            <button
              onClick={() => router.push("/login")}
              className="h-9 rounded-full border border-slate-200 px-4 text-xs font-bold text-[#06301C]"
            >
              Sign In
            </button>
          )}
          <button aria-label="Open menu" className="md:hidden">
            <Menu size={20} />
          </button>
        </div>
      </nav>
      <div className="h-7 overflow-hidden rounded-b-sm bg-[#06301C] px-3 text-center text-[9px] font-semibold leading-7 text-white/90">
        Live Nigerian events - Instant NGN tickets, shortest route maps &amp; QR gate check-in.
      </div>
    </header>
  );
}
