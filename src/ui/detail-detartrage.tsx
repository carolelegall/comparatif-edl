"use client";

import { useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ajouterDetartrage, basculerDetartrage, totalDetartrage, type DetailDetartrage } from "@/src/domain/detartrage";
import type { LigneVue } from "@/src/dossiers/vue";
import { AjoutElement } from "./ajout-element";

/**
 * Détail de la ligne de détartrage : chaque élément entartré, avec une croix pour le retirer et « + Ajouter un élément ».
 * Le forfait (1-2, 3-7, 8 et plus) et son prix sont recalculés par le serveur.
 */
export function DetailDetartrageLigne({
  detail,
  modifier,
}: {
  detail: DetailDetartrage;
  modifier: (corps: Record<string, unknown>, local: Partial<LigneVue>) => void;
}) {
  const total = totalDetartrage(detail);
  const basculer = (element: number, retire: boolean) => {
    const nouveau = basculerDetartrage(detail, element, retire);
    if (nouveau) modifier({ detartrage: { element, retire } }, { detailDetartrage: nouveau });
  };
  const [voirRetires, setVoirRetires] = useState(false);
  const retires = detail.elements.filter((e) => e.retire).length;
  const ajouter = ({ piece, texte, quantite: nombre }: { piece: string; texte: string; quantite: number }) =>
    modifier({ ajoutDetartrage: { piece, texte, nombre } }, { detailDetartrage: ajouterDetartrage(detail, { piece, texte, nombre }) });
  const pieces = [...new Set(detail.elements.map((e) => e.piece))];

  return (
    <div data-testid="detail-detartrage" className="space-y-1.5 px-1.5 py-1 text-xs">
      <p className="font-medium">Détartrage : {total} élément{total > 1 ? "s" : ""} entartré{total > 1 ? "s" : ""}</p>
      <ul className="space-y-0.5">
        {detail.elements.map((e, i) => (voirRetires || !e.retire) && (
          <li key={i} data-testid="element-detartrage" className="flex items-start gap-1">
            <span className={cn("min-w-0 flex-1 leading-snug", e.retire && "text-muted-foreground line-through")}>
              <span className="font-medium text-foreground">{e.piece}</span> : {e.texte}
              {e.nombre > 1 && <span className="text-muted-foreground"> (×{e.nombre})</span>}
            </span>
            <button
              type="button"
              onClick={() => basculer(i, !e.retire)}
              aria-label={e.retire ? `Remettre « ${e.texte} » dans le détartrage` : `Retirer « ${e.texte} » du détartrage`}
              title={e.retire ? "Remettre dans le détartrage" : "Retirer du détartrage"}
              className="mt-px shrink-0 rounded p-0.5 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {e.retire ? <RotateCcw className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      {retires > 0 && (
        <button type="button" onClick={() => setVoirRetires((v) => !v)} className="text-muted-foreground underline hover:text-foreground">
          {voirRetires ? "Masquer les éléments retirés" : `Voir les éléments retirés (${retires})`}
        </button>
      )}
      <AjoutElement titre="Ajouter un élément au détartrage" pieces={pieces} libelleQuantite="Nombre d'éléments" quantiteParDefaut={1} maximum={50} ajouter={ajouter} />
    </div>
  );
}
