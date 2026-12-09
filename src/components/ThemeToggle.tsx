"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";

type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "fitops-theme";
const THEME_CHANGE_EVENT = "fitops-theme-change";

function getSnapshot(): ThemeMode {
  const root = document.documentElement;
  if (root.classList.contains("dark")) return "dark";
  if (root.classList.contains("light")) return "light";
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getServerSnapshot(): ThemeMode {
  return "light";
}

function subscribe(callback: () => void): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => {
    media.removeEventListener("change", callback);
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
  };
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") {
      const root = document.documentElement;
      if (!root.classList.contains(saved)) {
        root.classList.remove("light", "dark");
        root.classList.add(saved);
        window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
      }
    }
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={
        theme === "light"
          ? "Switch to Midnight Ink (Dark)"
          : "Switch to Cobalt & Sun (Light)"
      }
      className="h-8 inline-flex shrink-0 items-center gap-1.5 rounded-md border border-outline-variant bg-surface px-2.5 text-[12px] font-medium text-on-surface transition-all duration-150 hover:bg-surface-subtle active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
    >
      <Icon
        name={theme === "light" ? "moon" : "sun"}
        className="h-3.5 w-3.5 text-primary"
      />
      {!compact && (
        <span className="hidden sm:inline">
          {theme === "light" ? "Dark" : "Light"}
        </span>
      )}
    </button>
  );
}
