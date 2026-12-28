"use client";

import { RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { ajouterElementMenage, basculerElement, calculerMenage, duree, modifierTempsElement, texteSansTemps, type DetailMenage } from "@/src/domain/menage";
import { plafondPiece } from "@/src/ia/nettoyage";
import { AjoutElement } from "./ajout-element";
import type { LigneVue } from "@/src/dossiers/vue";

/**
 * Détail de la ligne de ménage : chaque élément retenu, avec son temps et une croix pour le retirer (par exemple déjà
 * visible sur les photos d'entrée). Un élément retiré n'est plus affiché ; « Voir les éléments retirés » permet de le remettre.
 */
export function DetailMenageLigne({
  ligne,
  detail,
  modifier,
}: {
  ligne: LigneVue;
  detail: DetailMenage;
  modifier: (corps: Record<string, unknown>, local: Partial<LigneVue>) => void;
}) {
  const [voirRetires, setVoirRetires] = useState(false);
  const retires = detail.pieces.reduce((t, p) => t + p.elements.filter((e) => e.retire).length, 0);
  const basculer = (piece: number, element: number, retire: boolean) => {
    const nouveau = basculerElement(detail, piece, element, retire);
    if (!nouveau) return;
    const { heures, travaux } = calculerMenage(nouveau);
    modifier({ menage: { piece, element, retire } }, { detailMenage: nouveau, quantite: heures, travaux });
  };
  const changerTemps = (piece: number, element: number, minutes: number) => {
    const nouveau = modifierTempsElement(detail, piece, element, minutes);
    if (!nouveau) return;
    const { heures, travaux } = calculerMenage(nouveau);
    modifier({ tempsMenage: { piece, element, minutes } }, { detailMenage: nouveau, quantite: heures, travaux });
  };
  const ajouter = ({ piece, texte, quantite: minutes }: { piece: string; texte: string; quantite: number }) => {
    const plafond = plafondPiece(piece);
    const nouveau = ajouterElementMenage(detail, { piece, texte, minutes }, plafond === null ? null : Math.round(plafond * 60));
    const { heures, travaux } = calculerMenage(nouveau);
    modifier({ ajoutMenage: { piece, texte, minutes } }, { detailMenage: nouveau, quantite: heures, travaux });
  };

  return (
    <div data-testid="detail-menage" className="space-y-1.5 px-1.5 py-1 text-xs">
      <p className="font-medium">Ménage : {duree(ligne.quantite)} au total</p>
      {detail.pieces.map((p, i) => {
        if (!voirRetires && p.elements.every((e) => e.retire)) return null;
        const minutes = p.elements.filter((e) => !e.retire).reduce((t, e) => t + e.minutes, 0);
        const plafonne = p.plafondMinutes !== null && minutes > p.plafondMinutes;
        return (
          <div key={`${p.piece}-${i}`}>
            <p className="font-medium text-foreground">
              {p.piece}{" "}
              <span className="font-normal text-muted-foreground">
                ({duree((plafonne ? p.plafondMinutes! : minutes) / 60)}{plafonne ? ", temps maximum de la pièce" : ""})
              </span>
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {p.elements.map((e, j) => (voirRetires || !e.retire) && (
                <li key={j} data-testid="element-menage" className="flex items-start gap-1">
                  <span className={cn("min-w-0 flex-1 leading-snug", e.retire && "text-muted-foreground line-through")}>
                    {texteSansTemps(e.texte)}{" "}
                    <TempsEditable minutes={e.minutes} element={texteSansTemps(e.texte)} desactive={e.retire} onSave={(m) => changerTemps(i, j, m)} />
                  </span>
                  <button
                    type="button"
                    onClick={() => basculer(i, j, !e.retire)}
                    aria-label={e.retire ? `Remettre « ${e.texte} » dans le ménage` : `Retirer « ${e.texte} » du ménage`}
                    title={e.retire ? "Remettre dans le ménage" : "Retirer du ménage"}
                    className="mt-px shrink-0 rounded p-0.5 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    {e.retire ? <RotateCcw className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {retires > 0 && (
        <button type="button" onClick={() => setVoirRetires((v) => !v)} className="text-muted-foreground underline hover:text-foreground">
          {voirRetires ? "Masquer les éléments retirés" : `Voir les éléments retirés (${retires})`}
        </button>
      )}
      <AjoutElement titre="Ajouter un élément au ménage" pieces={detail.pieces.map((p) => p.piece)} libelleQuantite="Temps (minutes)" quantiteParDefaut={10} maximum={600} ajouter={ajouter} />
    </div>
  );
}

/** Temps d'un élément, modifiable d'un clic : « (20 min) » devient un petit champ ; Entrée valide, Échap annule. */
function TempsEditable({ minutes, element, desactive, onSave }: { minutes: number; element: string; desactive: boolean; onSave: (m: number) => void }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  if (saisie === null) {
    return (
      <button
        type="button"
        disabled={desactive}
        onClick={() => setSaisie(String(minutes))}
        aria-label={`Modifier le temps de « ${element} » (${minutes} min)`}
        title="Modifier le temps"
        className="whitespace-nowrap rounded text-primary underline decoration-dotted underline-offset-2 outline-none hover:decoration-solid focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:text-inherit disabled:no-underline"
      >
        ({minutes} min)
      </button>
    );
  }
  const n = Number(saisie.replace(",", "."));
  const valide = Number.isInteger(n) && n >= 1 && n <= 600;
  const valider = () => {
    if (!valide) return;
    if (n !== minutes) onSave(n);
    setSaisie(null);
  };
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
      <input
        autoFocus
        inputMode="numeric"
        aria-label={`Temps de « ${element} » en minutes`}
        aria-invalid={!valide}
        value={saisie}
        onChange={(ev) => setSaisie(ev.target.value)}
        onBlur={valider}
        onKeyDown={(ev) => {
          if (ev.key === "Enter") { ev.preventDefault(); valider(); }
          if (ev.key === "Escape") { ev.preventDefault(); setSaisie(null); }
        }}
        className="h-6 w-12 rounded border border-input bg-card px-1 text-right text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive"
      />
      min
    </span>
  );
}
