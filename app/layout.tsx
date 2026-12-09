import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Inter (variable) embarquée localement : pas de dépendance réseau au build.
const inter = localFont({
  src: [
    { path: "./fonts/inter-latin-wght-normal.woff2", style: "normal" },
    { path: "./fonts/inter-latin-ext-wght-normal.woff2", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Comparatif EDL",
  description: "Comparez les états des lieux d'entrée et de sortie et préparez la restitution du dépôt de garantie.",
};

// Le nonce de la CSP (middleware.ts) change à chaque requête : aucune page ne peut être prérendue au build,
// sinon ses <script> n'auraient pas de nonce et seraient bloqués.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={inter.variable}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
