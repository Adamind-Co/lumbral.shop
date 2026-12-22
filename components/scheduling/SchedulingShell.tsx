"use client";

import React, { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import styles from "./scheduling.module.css";

export type SchedulingTheme = "light" | "dark";

const STORAGE_KEY = "luma-agenda-theme";
const listeners = new Set<() => void>();

function readTheme(): SchedulingTheme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
    window.removeEventListener("storage", listener);
  };
}

const ThemeContext = createContext<{ theme: SchedulingTheme; toggle: () => void }>({
  theme: "light",
  toggle: () => {},
});

export function useSchedulingTheme() {
  return useContext(ThemeContext);
}

/** Scoped light/dark theme for the agenda and customers screens. */
export function SchedulingShell({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as SchedulingTheme);

  const toggle = useCallback(() => {
    const next: SchedulingTheme = readTheme() === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the theme simply won't persist
    }
    listeners.forEach((l) => l());
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      <div className={styles.root} data-theme={theme}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function ThemeToggle() {
  const { theme, toggle } = useSchedulingTheme();
  const label = theme === "dark" ? "Usar modo claro" : "Usar modo oscuro";
  return (
    <button type="button" className={styles.iconBtnGhost} onClick={toggle} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={17} strokeWidth={1.8} /> : <Moon size={17} strokeWidth={1.8} />}
    </button>
  );
}
