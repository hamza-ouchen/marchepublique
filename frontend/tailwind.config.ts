import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Wired to the CSS custom properties in app/globals.css instead of fixed
        // hex, so every Tailwind utility below (bg-ink, text-greenbrand, etc.)
        // follows the dark/light toggle (html[data-theme]) instead of always
        // rendering the light-mode palette. The *-rgb variables exist specifically
        // so opacity modifiers (bg-paper/50, border-line/80...) keep working.
        ink: "rgb(var(--ink-rgb) / <alpha-value>)",
        paper: "rgb(var(--paper-rgb) / <alpha-value>)",
        white: "rgb(var(--white-rgb) / <alpha-value>)",
        greenbrand: "rgb(var(--greenbrand-rgb) / <alpha-value>)",
        greenbg: "var(--greenbg)",
        amberbrand: "rgb(var(--amberbrand-rgb) / <alpha-value>)",
        amberbg: "var(--amberbg)",
        redbrand: "rgb(var(--redbrand-rgb) / <alpha-value>)",
        redbg: "var(--redbg)",
        terra: "rgb(var(--terra-rgb) / <alpha-value>)",
        muted: "var(--muted)",
        line: "rgb(var(--line-rgb) / <alpha-value>)",
        surface: "rgb(var(--surface-rgb) / <alpha-value>)",
        "surface-muted": "var(--surface-muted)",
        "ink-soft": "var(--ink-soft)",
        // Alias historiques conservés
        emerald: "rgb(var(--greenbrand-rgb) / <alpha-value>)",
        emeraldbg: "var(--greenbg)",
        gold: "rgb(var(--amberbrand-rgb) / <alpha-value>)",
        goldbg: "var(--amberbg)",
        crimson: "rgb(var(--redbrand-rgb) / <alpha-value>)",
        crimsonbg: "var(--redbg)",
        slate: "var(--muted)",
        night: "#0a1722",
      },
      fontFamily: {
        display: ["Fraunces", "Georgia", "serif"],
        body: ["Inter", "Arial", "sans-serif"],
        arabic: ["IBM Plex Sans Arabic", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 40px rgba(31, 107, 82, 0.15)",
        card: "0 8px 30px rgba(15, 30, 46, 0.08)",
        premium: "0 20px 60px rgba(15, 30, 46, 0.12)",
      },
      animation: {
        "fade-up": "fadeUp 0.5s ease-out forwards",
        float: "float 6s ease-in-out infinite",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-10px)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
