"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";

type ThemeMode = "light" | "dark" | "system";

type ThemeContextValue = {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  setTheme: () => {},
});

function getStoredTheme(defaultTheme: ThemeMode): ThemeMode {
  if (typeof window === "undefined") return defaultTheme;
  const saved = window.localStorage.getItem("spotpass-theme");
  return saved === "light" || saved === "dark" || saved === "system"
    ? saved
    : defaultTheme;
}

function subscribeToTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("spotpass-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("spotpass-theme-change", callback);
  };
}

function subscribeToSystemTheme(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getSystemThemeSnapshot() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveTheme(mode: ThemeMode, systemDark: boolean): "light" | "dark" {
  if (mode === "system") {
    return systemDark ? "dark" : "light";
  }
  return mode;
}

export function ThemeProvider({
  children,
  defaultTheme = "light",
}: {
  children: ReactNode;
  attribute?: string;
  defaultTheme?: ThemeMode;
  enableSystem?: boolean;
}) {
  const getTheme = useCallback(
    () => getStoredTheme(defaultTheme),
    [defaultTheme],
  );
  const getDefaultTheme = useCallback(() => defaultTheme, [defaultTheme]);
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getTheme,
    getDefaultTheme,
  );
  const systemDark = useSyncExternalStore(
    subscribeToSystemTheme,
    getSystemThemeSnapshot,
    () => false,
  );
  const resolvedTheme = resolveTheme(theme, systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
  }, [resolvedTheme]);

  const setTheme = useCallback((next: ThemeMode) => {
    window.localStorage.setItem("spotpass-theme", next);
    window.dispatchEvent(new Event("spotpass-theme-change"));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
