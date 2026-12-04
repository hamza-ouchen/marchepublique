import type { Metadata } from "next";
import ThemeToggle from "@/components/theme-toggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "CapMarchés — Intelligence marchés publics au Maroc",
  description:
    "Repérez les appels d'offres pertinents, analysez leur adéquation avec votre activité, et recevez un digest quotidien. Match /100, verdicts justifiés, sources traçables.",
  icons: { icon: "/capmarches-mark.png" },
};

// Runs before paint so the page never flashes the wrong theme. Reads the
// same "capmarches-theme" localStorage key the static landing.html uses, so
// the choice follows the visitor across both.
const noFlashThemeScript = `(function(){try{var t=localStorage.getItem("capmarches-theme")||"dark";document.documentElement.setAttribute("data-theme",t)}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashThemeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        {children}
        <ThemeToggle />
      </body>
    </html>
  );
}
