"use client";

import Link from "next/link";
import { Monitor, Moon, Sun } from "lucide-react";
import Navbar from "@/components/Navbar";
import { useTheme } from "@/components/ThemeProvider";

const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Use device setting", icon: Monitor },
] as const;

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#F7FAF8] text-[#06301C] dark:bg-[#07140d] dark:text-[#ECF8F0]">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0FA958]">
          Preferences
        </p>
        <h1 className="mt-2 text-3xl font-extrabold">Settings</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-white/60">
          Choose how Spotpass looks on this device.
        </p>

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#10251a]">
          <h2 className="text-lg font-bold">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-white/55">
            Your choice is saved in this browser.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {themes.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
                className={`flex min-h-14 items-center gap-3 rounded-2xl border px-4 text-left text-sm font-semibold transition ${
                  theme === value
                    ? "border-[#0FA958] bg-[#E8F6ED] text-[#06301C] dark:bg-[#17472D] dark:text-white"
                    : "border-slate-200 hover:border-[#0FA958] dark:border-white/10 dark:hover:border-[#0FA958]"
                }`}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </section>

        <p className="mt-6 text-sm text-slate-500 dark:text-white/55">
          Need your tickets or event dashboard? Visit{" "}
          <Link className="font-semibold text-[#0FA958] hover:underline" href="/my-events">
            My events
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
