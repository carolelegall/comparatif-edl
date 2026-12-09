"use client";

import { useEffect, useRef } from "react";

/** Attend qu'une image soit chargée ou en erreur. */
const chargee = (img: HTMLImageElement) =>
  img.complete ? Promise.resolve() : new Promise<void>((r) => { img.addEventListener("load", () => r(), { once: true }); img.addEventListener("error", () => r(), { once: true }); });

/**
 * Barre d'actions affichée à l'écran seulement (aucune donnée en propriété : les photos restent dans le serveur).
 * Une fois polices et photos chargées, retire les photos illisibles, signale la page prête (`data-impression-prete`,
 * attendu par la génération du PDF) et, avec `automatique`, ouvre la boîte d'impression (une seule fois).
 */
export function DeclencheurImpression({ automatique }: { automatique: boolean }) {
  const lance = useRef(false);
  useEffect(() => {
    if (lance.current) return;
    lance.current = true;
    void (async () => {
      await document.fonts.ready;
      const images = [...document.images];
      await Promise.all(images.map(chargee));
      for (const img of images) {
        if (img.naturalWidth > 0) continue;
        if (img.dataset.logo !== undefined) img.remove(); // logo illisible : le nom de l'agence reste
        else img.closest("figure")?.remove();
      }
      for (const bloc of document.querySelectorAll(".photos")) if (!bloc.querySelector("figure")) bloc.closest("tr")?.remove();
      document.documentElement.dataset.impressionPrete = "1";
      if (automatique) window.print();
    })();
  }, [automatique]);
  return (
    <div className="barre">
      <button type="button" onClick={() => window.print()}>Imprimer</button>
    </div>
  );
}
