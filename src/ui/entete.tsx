"use client";

import { CarteAgence, Marque } from "./menu-lateral";

/** Bandeau du haut sur petit écran seulement (le menu de gauche est masqué). */
export function Entete({ agenceNom }: { agenceNom: string }) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b bg-sidebar px-4 md:hidden">
      <Marque />
      <div className="w-48"><CarteAgence agenceNom={agenceNom} /></div>
    </header>
  );
}
