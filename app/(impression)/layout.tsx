import type { Metadata } from "next";
import "./impression.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Mise en page minimale du document imprimable : ni en-tête ni navigation de l'application. */
export default function LayoutImpression({ children }: { children: React.ReactNode }) {
  return <div className="impression">{children}</div>;
}
