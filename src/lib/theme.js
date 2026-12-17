import { useCallback, useEffect, useState } from "react";

const KEY = "postpilot-theme";

function apply(dark) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", dark);
}

/** Reads the stored (or system) theme after mount and keeps it on <html>. */
export function useTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(KEY);
    const prefers = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false;
    const next = stored ? stored === "dark" : prefers;
    setDark(next);
    apply(next);
  }, []);

  const toggle = useCallback(() => {
    setDark((current) => {
      const next = !current;
      apply(next);
      localStorage.setItem(KEY, next ? "dark" : "light");
      return next;
    });
  }, []);

  return { dark, toggle };
}