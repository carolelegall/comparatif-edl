import Link from "next/link";

/** Liens vers les textes juridiques (pied des pages de connexion et des pages juridiques). */
export function LiensLegaux() {
  return (
    <nav aria-label="Informations légales" className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <Link href="/cgu" className="hover:text-foreground hover:underline">Conditions d&apos;utilisation</Link>
      <Link href="/mentions-legales" className="hover:text-foreground hover:underline">Mentions légales</Link>
      <Link href="/confidentialite" className="hover:text-foreground hover:underline">Confidentialité</Link>
    </nav>
  );
}
