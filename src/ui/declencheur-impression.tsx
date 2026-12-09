"use client";

import { useEffect, useRef } from "react";

/**
 * Barre d'actions affichée à l'écran seulement. Avec `automatique`, ouvre la boîte d'impression une fois
 * les polices et les photos chargées (une seule fois).
 */
export function DeclencheurImpression({ automatique }: { automatique: boolean }) {
  const lance = useRef(false);
  useEffect(() => {
    if (!automatique || lance.current) return;
    lance.current = true;
    void (async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
      window.print();
    })();
  }, [automatique]);
  return (
    <div className="barre">
      <button type="button" onClick={() => window.print()}>Imprimer</button>
    </div>
  );
}
