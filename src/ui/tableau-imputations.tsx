"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { montantsLigne } from "@/src/domain/recap";
import { formaterEuros } from "@/src/domain/nombres";
import type { LigneVue, PhotoVue } from "@/src/dossiers/vue";
import { LigneImputation, type ActionsLigne } from "./ligne-imputation";

type Props = {
  lignes: LigneVue[];
  photosDossier: PhotoVue[];
  actions: ActionsLigne;
  ajouterLigne: (piece: string, options?: { posteId?: string; element?: string }) => Promise<boolean>;
  postes: PosteChoix[];
};

const COLONNES = ["Élément", "Entrée", "Sortie", "Travaux", "Domaine", "Qté", "Unité", "PU TTC", "Vétusté %", "Part locataire %", "Total TTC", ""];

/** Tableau des imputations : une ligne par dégradation, regroupées par pièce (repliables, sous-total net). */
export function TableauImputations({ lignes, photosDossier, actions, ajouterLigne, postes }: Props) {
  const [repliees, setRepliees] = useState<Set<string>>(new Set());
  const [nouvellePiece, setNouvellePiece] = useState(false);
  const [ajoutDans, setAjoutDans] = useState<string | null>(null);

  const pieces = useMemo(() => {
    const groupes = new Map<string, LigneVue[]>();
    for (const l of lignes) groupes.set(l.piece, [...(groupes.get(l.piece) ?? []), l]);
    return [...groupes.entries()];
  }, [lignes]);

  const basculer = (piece: string) =>
    setRepliees((s) => {
      const n = new Set(s);
      if (!n.delete(piece)) n.add(piece);
      return n;
    });

  return (
    <section aria-labelledby="titre-imputations" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titre-imputations" className="text-lg font-semibold tracking-tight">Imputations locatives</h2>
        <Button variant="outline" size="sm" onClick={() => setNouvellePiece(true)}>
          + Ajouter une pièce
        </Button>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-secondary">
        <table className="w-full min-w-[820px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b bg-muted/40 text-left">
              {COLONNES.map((c, i) => (
                <th key={i} scope="col" className={cn("h-9 whitespace-nowrap px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground", ["Vétusté %", "Part locataire %", "Qté", "PU TTC", "Total TTC"].includes(c) && "text-right", ["Part locataire %", "Vétusté %", "PU TTC", "Total TTC"].includes(c) && "whitespace-normal leading-tight", i === COLONNES.length - 1 && "sticky right-0 bg-secondary")}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          {pieces.length === 0 && (
            <tbody>
              <tr><td colSpan={COLONNES.length} className="px-4 py-10 text-center text-sm text-muted-foreground">Aucune imputation pour l&apos;instant.</td></tr>
            </tbody>
          )}
          {pieces.map(([piece, items]) => {
            const replie = repliees.has(piece);
            const sousTotal = items.reduce((t, l) => t + (montantsLigne(l).net ?? 0), 0);
            return (
              <tbody key={piece}>
                <tr data-testid={`groupe-${piece}`} className="border-b bg-secondary/60">
                  <td colSpan={COLONNES.length} className="px-3 py-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-expanded={!replie}
                        aria-label={`${replie ? "Déplier" : "Replier"} ${piece}`}
                        onClick={() => basculer(piece)}
                        className="flex items-center gap-2 rounded-md px-1 py-0.5 text-sm font-semibold outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/40"
                      >
                        {replie ? <ChevronRight className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                        {piece}
                      </button>
                      <span className="text-xs text-muted-foreground">{items.length} ligne{items.length > 1 ? "s" : ""}</span>
                      <div className="ml-auto flex items-center gap-4">
                        <Button variant="ghost" size="sm" onClick={() => setAjoutDans(piece)}>+ Ajouter une ligne</Button>
                        <span className="text-xs text-muted-foreground">
                          Sous-total net <span data-testid="sous-total" className="ml-1 text-sm font-semibold tabular-nums text-foreground">{formaterEuros(sousTotal)}</span>
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
                {!replie && items.map((l) => <LigneImputation key={l.id} ligne={l} photosDossier={photosDossier} actions={actions} />)}
              </tbody>
            );
          })}
        </table>
      </div>
      {nouvellePiece && <DialogueAjout piecesExistantes={pieces.map(([p]) => p)} postes={postes} onClose={() => setNouvellePiece(false)} creer={ajouterLigne} />}
      {ajoutDans && <DialogueAjout piece={ajoutDans} piecesExistantes={pieces.map(([p]) => p)} postes={postes} onClose={() => setAjoutDans(null)} creer={ajouterLigne} />}
    </section>
  );
}

/** Pièces proposées dans le menu (« Autre… » permet d'en saisir une autre). */
const PIECES_COURANTES = [
  "Entrée", "Couloir", "Dégagement", "Séjour", "Salon", "Salle à manger", "Cuisine", "Chambre 1", "Chambre 2", "Chambre 3",
  "Chambre 4", "Bureau", "Salle de bains", "Salle d'eau", "WC", "Buanderie", "Cellier", "Dressing", "Mezzanine", "Escalier",
  "Garage", "Cave", "Grenier", "Balcon", "Terrasse", "Jardin", "Extérieurs", "Logement",
];
const AUTRE = "__autre__";

export type PosteChoix = { id: string; libelle: string; domaine: string };

/**
 * Ajouter une ligne : dans une pièce donnée (« + Ajouter une ligne ») ou dans une nouvelle pièce choisie dans un menu.
 * Le poste se choisit dans la bibliothèque (recherche au clavier) : travaux, unité, prix et vétusté en sont repris.
 */
function DialogueAjout({
  piece: pieceFixe, piecesExistantes, postes, onClose, creer,
}: {
  piece?: string; piecesExistantes: string[]; postes: PosteChoix[]; onClose: () => void;
  creer: (piece: string, options: { posteId?: string; element?: string }) => Promise<boolean>;
}) {
  const proposees = PIECES_COURANTES.filter((p) => !piecesExistantes.includes(p));
  const [choix, setChoix] = useState(proposees[0] ?? AUTRE);
  const [autre, setAutre] = useState("");
  const [element, setElement] = useState("");
  const [poste, setPoste] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const piece = pieceFixe ?? (choix === AUTRE ? autre.trim() : choix);
  const parLibelle = new Map(postes.map((p) => [p.libelle, p.id]));
  const posteId = parLibelle.get(poste.trim());
  async function valider(e: React.FormEvent) {
    e.preventDefault();
    if (!piece || (poste.trim() && !posteId)) return;
    setEnvoi(true);
    const ok = await creer(piece, { posteId, element: element.trim() || undefined });
    setEnvoi(false);
    if (ok) onClose();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={valider} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{pieceFixe ? `Ajouter une ligne : ${pieceFixe}` : "Ajouter une pièce"}</DialogTitle>
            <DialogDescription>Choisissez le poste dans votre bibliothèque : travaux, prix et vétusté sont remplis pour vous.</DialogDescription>
          </DialogHeader>
          {!pieceFixe && (
            <div className="grid gap-2">
              <label className="grid gap-1 text-sm font-medium">Pièce
                <select aria-label="Pièce" value={choix} onChange={(e) => setChoix(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-2 text-sm font-normal outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30">
                  {proposees.map((p) => <option key={p}>{p}</option>)}
                  <option value={AUTRE}>Autre…</option>
                </select>
              </label>
              {choix === AUTRE && <Input autoFocus aria-label="Nom de la pièce" placeholder="Ex. Chambre parentale" maxLength={100} value={autre} onChange={(e) => setAutre(e.target.value)} />}
            </div>
          )}
          <label className="grid gap-1 text-sm font-medium">Élément <span className="font-normal text-muted-foreground">(facultatif)</span>
            <Input value={element} onChange={(e) => setElement(e.target.value)} maxLength={200} placeholder="Ex. Porte, Murs, Robinet" />
          </label>
          <label className="grid gap-1 text-sm font-medium">Poste de la bibliothèque <span className="font-normal text-muted-foreground">(tapez pour chercher)</span>
            <Input list="postes-bibliotheque" aria-label="Poste de la bibliothèque" value={poste} onChange={(e) => setPoste(e.target.value)} placeholder="Ex. rebouchage, serrure, ménage…" />
            <datalist id="postes-bibliotheque">{postes.map((p) => <option key={p.id} value={p.libelle}>{p.domaine}</option>)}</datalist>
            {poste.trim() && !posteId && <span className="text-xs font-normal text-amber-700">Choisissez un poste dans la liste, ou videz le champ pour une ligne vierge.</span>}
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={!piece || (!!poste.trim() && !posteId) || envoi}>{pieceFixe ? "Ajouter la ligne" : "Créer la pièce"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
