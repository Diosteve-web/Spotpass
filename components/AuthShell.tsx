"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Eye, EyeOff, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import AuthVisual from "@/components/AuthVisual";

export const authInputClass =
  "h-11 w-full rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0FA958] focus:ring-2 focus:ring-[#0FA958]/15 dark:border-white/10 dark:bg-[#10251a] dark:text-white dark:placeholder:text-white/40";

export const authLabelClass =
  "text-xs font-bold text-slate-700 dark:text-white/80";

export const authSubmitClass =
  "flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#06301C] text-sm font-bold text-white transition hover:bg-[#0A4429] disabled:cursor-not-allowed disabled:opacity-70 dark:bg-[#0FA958] dark:text-[#04200F] dark:hover:bg-[#12B862]";

type AuthShellProps = {
  title: string;
  accent: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
};

export function AuthShell({
  title,
  accent,
  subtitle,
  footer,
  children,
}: AuthShellProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isDark = mounted && resolvedTheme === "dark";
  const isLight = mounted && !isDark;

  return (
    <main className="flex min-h-screen bg-[#F7FAF8] dark:bg-[#07140d]">
      <AuthVisual />

      <section className="relative flex w-full flex-col px-6 py-6 md:w-1/2">
        <div className="absolute right-6 top-6 flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm sm:right-8 sm:top-8 dark:border-white/10 dark:bg-[#10251a]">
          <button
            type="button"
            onClick={() => setTheme("light")}
            aria-label="Use light theme"
            aria-pressed={isLight}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
              isLight
                ? "bg-[#E3F3E9] text-[#06301C]"
                : "text-slate-400 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <Sun size={14} />
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            aria-label="Use dark theme"
            aria-pressed={isDark}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
              isDark
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <Moon size={14} />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center py-14">
          <div className="auth-form-enter w-full max-w-[400px]">
            <div className="mb-6">
              <h2 className="text-[30px] font-extrabold tracking-tight text-[#06301C] dark:text-white">
                {title}{" "}
                <span className="font-serif italic text-[#0FA958]">{accent}</span>
              </h2>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-white/60 sm:text-sm">
                {subtitle}
              </p>
            </div>
            {children}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[400px] border-t border-[#E1EDE5] pt-5 text-center text-xs text-slate-500 dark:border-white/10 dark:text-white/60">
          {footer}
        </div>
      </section>
    </main>
  );
}

export function GoogleButton({
  onClick,
  label = "Continue with Google",
  disabled = false,
}: {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-full items-center justify-center gap-3 rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-70 dark:border-white/10 dark:bg-[#10251a] dark:text-white dark:hover:border-white/25"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M17.64 9.2c0-.63-.06-1.23-.16-1.8H9v3.4h4.84a4.14 4.14 0 0 1-1.8 2.72v2.22h2.9c1.7-1.56 2.7-3.86 2.7-6.54Z"
        />
        <path
          fill="#34A853"
          d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.22c-.8.54-1.83.86-3.06.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.29A9 9 0 0 0 9 18Z"
        />
        <path
          fill="#FBBC05"
          d="M3.95 10.75A5.4 5.4 0 0 1 3.66 9c0-.61.1-1.2.29-1.75V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.99-2.29Z"
        />
        <path
          fill="#EA4335"
          d="M9 3.54c1.32 0 2.5.45 3.44 1.34l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l2.99 2.29C4.66 5.12 6.65 3.54 9 3.54Z"
        />
      </svg>
      {label}
    </button>
  );
}

export function OrDivider({
  text = "or use your email",
}: {
  text?: string;
}) {
  return (
    <div className="my-5 flex items-center gap-3">
      <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
      <span className="text-[10px] font-medium text-slate-400 dark:text-white/40">
        {text}
      </span>
      <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
    </div>
  );
}

export function PasswordField({
  id,
  label = "Password",
  value,
  onChange,
  placeholder,
  autoComplete,
  minLength,
  labelAside,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  minLength?: number;
  labelAside?: ReactNode;
}) {
  const [show, setShow] = useState(false);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={id} className={authLabelClass}>
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={`${authInputClass} pr-12`}
        />
        <button
          type="button"
          onClick={() => setShow((current) => !current)}
          className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}
