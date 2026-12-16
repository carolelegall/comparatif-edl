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
  ajouterLigne: (piece: string) => Promise<boolean>;
};

const COLONNES = ["Élément", "Entrée", "Sortie", "Travaux", "Domaine", "Qté", "Unité", "PU TTC", "Vétusté %", "Part locataire %", "Total TTC", ""];

/** Tableau des imputations : une ligne par dégradation, regroupées par pièce (repliables, sous-total net). */
export function TableauImputations({ lignes, photosDossier, actions, ajouterLigne }: Props) {
  const [repliees, setRepliees] = useState<Set<string>>(new Set());
  const [nouvellePiece, setNouvellePiece] = useState(false);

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
                        <Button variant="ghost" size="sm" onClick={() => void ajouterLigne(piece)}>+ Ajouter une ligne</Button>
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
      {nouvellePiece && <DialogueNouvellePiece onClose={() => setNouvellePiece(false)} creer={ajouterLigne} />}
    </section>
  );
}

function DialogueNouvellePiece({ onClose, creer }: { onClose: () => void; creer: (piece: string) => Promise<boolean> }) {
  const [nom, setNom] = useState("");
  const [envoi, setEnvoi] = useState(false);
  async function valider(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim()) return;
    setEnvoi(true);
    const ok = await creer(nom.trim());
    setEnvoi(false);
    if (ok) onClose();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <form onSubmit={valider} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Ajouter une pièce</DialogTitle>
            <DialogDescription>La pièce est créée avec une première ligne à compléter.</DialogDescription>
          </DialogHeader>
          <Input autoFocus aria-label="Nom de la pièce" placeholder="Ex. Chambre 1" maxLength={100} value={nom} onChange={(e) => setNom(e.target.value)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={!nom.trim() || envoi}>Créer la pièce</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
