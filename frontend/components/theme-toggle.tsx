"use client";

import { useEffect, useState } from "react";

/**
 * Site-wide light/dark toggle. Floating button, bottom-end corner.
 * Reads/writes the same `data-theme` attribute the no-flash init
 * script (see app/layout.tsx) sets before paint, and persists the
 * choice in localStorage under "capmarches-theme" — the same key the
 * static landing.html uses, so the choice follows across both.
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "dark" : "light");
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("capmarches-theme", next);
    } catch {
      // ignore (private browsing, storage disabled, etc.)
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}
      title={theme === "dark" ? "Thème clair" : "Thème sombre"}
      style={{
        position: "fixed",
        insetInlineEnd: 20,
        insetBlockEnd: 20,
        zIndex: 90,
        width: 46,
        height: 46,
        borderRadius: "50%",
        border: "1px solid var(--line)",
        background: "var(--surface)",
        color: "var(--ink)",
        boxShadow: "var(--shadow-card)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        fontSize: 19,
        transition: "transform .25s ease, border-color .25s ease",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.transform = "translateY(-2px) scale(1.05)")}
      onMouseLeave={(e) => (e.currentTarget.style.transform = "none")}
    >
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  );
}
