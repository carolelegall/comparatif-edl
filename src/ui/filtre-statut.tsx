"use client";

import { ListFilter } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const OPTIONS = [
  { valeur: "", libelle: "Tous les dossiers" },
  { valeur: "A_TRAITER", libelle: "Dossiers créés" },
  { valeur: "EN_COURS", libelle: "Dossiers en cours" },
  { valeur: "VALIDE", libelle: "Dossiers validés" },
];

/** Menu déroulant de filtre par statut : met à jour `?statut=` sans toucher à la recherche. */
export function FiltreStatut() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function changer(v: string) {
    const suivant = new URLSearchParams(params.toString());
    if (v) suivant.set("statut", v);
    else suivant.delete("statut");
    router.replace(suivant.size ? `${pathname}?${suivant}` : pathname);
  }

  return (
    <div className="relative">
      <ListFilter className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <select
        aria-label="Filtrer les dossiers"
        value={params.get("statut") ?? ""}
        onChange={(e) => changer(e.target.value)}
        className="h-9 appearance-none rounded-md border border-input bg-card pl-9 pr-8 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {OPTIONS.map((o) => <option key={o.valeur} value={o.valeur}>{o.libelle}</option>)}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">▾</span>
    </div>
  );
}
