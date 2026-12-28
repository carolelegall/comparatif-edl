import Link from "next/link";
import { LiensLegaux } from "@/src/ui/liens-legaux";

/** Pages juridiques : lisibles sans être connecté (obligation légale), avec le bandeau de chiffrEDL. */
export default function LayoutLegal({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-card">
      <header className="bg-sidebar">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/" aria-label="chiffrEDL, accueil">
            {/* eslint-disable-next-line @next/next/no-img-element -- petite image statique */}
            <img src="/marque/logo-chiffredl.jpg" alt="chiffrEDL" width={160} height={48} className="h-auto w-40" />
          </Link>
          <Link href="/" className="text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground hover:underline">Retour à l&apos;application</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">{children}</main>
      <footer className="border-t py-6"><LiensLegaux /></footer>
    </div>
  );
}
