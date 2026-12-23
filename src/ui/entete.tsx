"use client";

import { CarteAgence, Marque } from "./menu-lateral";

/** Bandeau du haut sur petit écran seulement (le menu de gauche est masqué). */
export function Entete({ agenceNom }: { agenceNom: string }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 bg-sidebar px-4 text-sidebar-foreground md:hidden">
      <div className="w-40"><Marque /></div>
      <div className="w-48"><CarteAgence agenceNom={agenceNom} /></div>
    </header>
  );
}
