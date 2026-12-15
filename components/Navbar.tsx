"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useTheme } from "@/components/ThemeProvider";
import {
  Menu,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type NavItem = { label: string; href: string; protectedRoute?: boolean };

// The screenshot shows four tabs. To bring back more, add a line here, e.g.:
// { label: "Live Chat", href: "/events/1/chat", protectedRoute: true },
// { label: "Directions", href: "/directions", protectedRoute: true },
const NAV_ITEMS: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Explore", href: "/explore" },
  { label: "Event", href: "/my-events", protectedRoute: true },
  { label: "Scan", href: "/scan", protectedRoute: true },
];

export default function Navbar() {
  return (
    <Suspense fallback={<NavbarFallback />}>
      <NavbarContent />
    </Suspense>
  );
}

function NavbarFallback() {
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-[#09180f]/95">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between px-4">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <Image
              src="/logo.jpeg"
              alt="Spotpass"
              width={150}
              height={86}
              priority
              className="h-9 w-[132px] rounded-md object-cover"
            />
          </Link>
          <nav className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-white/65">
            <Link href="/">Home</Link>
            <Link href="/explore">Explore</Link>
          </nav>
        </div>
      </header>
      <div className="bg-[#06301C] px-10 py-2 text-center text-[11px] font-medium text-white">
        Live Nigerian events · Instant ₦ NGN tickets, shortest route maps
        &amp; QR gate check-in.
      </div>
    </>
  );
}

function NavbarContent() {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showBanner, setShowBanner] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  const name: string =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "Guest";

  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "G";

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  const handleProtectedRoute = (path: string) => {
    setMenuOpen(false);
    router.push(user ? path : "/login");
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const tabClass = (active: boolean) =>
    `rounded-full px-4 py-1.5 text-xs font-semibold transition ${
      active
        ? "bg-[#CFEBD9] text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]"
        : "text-slate-600 hover:text-[#06301C] dark:text-white/65 dark:hover:text-white"
    }`;

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-[#09180f]/95">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between px-4">
          {/* Logo */}
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <Image
              src="/logo.jpeg"
              alt="Spotpass"
              width={150}
              height={86}
              priority
              className="h-9 w-[132px] rounded-md object-cover"
            />
          </Link>

          {/* Center tabs (desktop) */}
          <nav className="hidden items-center gap-1 rounded-full bg-[#EEF5F0] p-1 dark:bg-white/5 md:flex">
            {NAV_ITEMS.map((item) =>
              item.protectedRoute ? (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => handleProtectedRoute(item.href)}
                  className={tabClass(isActive(item.href))}
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={tabClass(isActive(item.href))}
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {pathname !== "/" && (
              <button
                type="button"
                onClick={() => handleProtectedRoute("/organizer/create")}
                className="hidden h-9 items-center gap-1 rounded-full bg-[#06301C] px-4 text-xs font-bold text-white sm:flex"
              >
                <Plus size={14} />
                Create event
              </button>
            )}

            <Link
              href="/settings"
              aria-label="Settings"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-white/70 sm:flex"
            >
              <SlidersHorizontal size={14} />
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-white/70"
            >
              {mounted && resolvedTheme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            {user ? (
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-xs font-semibold text-[#06301C] dark:border-white/10 dark:bg-white/5 dark:text-white">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0FA958] text-[10px] font-bold text-white">
                  {initials}
                </span>
                <span className="hidden sm:inline">
                  Hi {name.split(" ")[0]}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="h-9 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-[#06301C] dark:border-white/10 dark:bg-white/5 dark:text-white"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Open menu"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-white/70 md:hidden"
            >
              {menuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#09180f] md:hidden">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const cls = `rounded-xl px-3 py-2 text-left text-sm font-semibold ${
                  isActive(item.href)
                    ? "bg-[#E3F3E9] text-[#06301C] dark:bg-[#17472D] dark:text-[#BDEACB]"
                    : "text-slate-600 dark:text-white/65"
                }`;
                return item.protectedRoute ? (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => handleProtectedRoute(item.href)}
                    className={cls}
                  >
                    {item.label}
                  </button>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cls}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {pathname !== "/" && (
                <button
                  type="button"
                  onClick={() => handleProtectedRoute("/organizer/create")}
                  className="mt-2 flex h-10 items-center justify-center gap-1 rounded-full bg-[#06301C] text-sm font-bold text-white"
                >
                  <Plus size={14} />
                  Create event
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Announcement bar */}
      {showBanner && (
        <div className="relative bg-[#06301C] px-10 py-2 text-center text-[11px] font-medium text-white">
          <p>
            Live Nigerian events · Instant ₦ NGN tickets, shortest route maps
            &amp; QR gate check-in.
          </p>
          <button
            type="button"
            onClick={() => setShowBanner(false)}
            aria-label="Close announcement"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/70 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}