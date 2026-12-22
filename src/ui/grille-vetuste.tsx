"use client";

import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { CategorieVue } from "@/src/bibliotheque/edition";
import type { Valeurs } from "@/src/bibliotheque/vetuste-agence";
import { appelerApi, ErreurApi } from "./api-dossier";

type Champ = "dureeVieAns" | "franchiseAns" | "tauxAnnuel" | "partResiduelle";
const COLONNES: { champ: Champ; titre: string; suffixe: string }[] = [
  { champ: "dureeVieAns", titre: "Durée de vie", suffixe: "ans" },
  { champ: "franchiseAns", titre: "Franchise", suffixe: "ans" },
  { champ: "tauxAnnuel", titre: "Usure par an", suffixe: "%" },
  { champ: "partResiduelle", titre: "Part résiduelle", suffixe: "%" },
];
const nombreFr = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

type Ligne = CategorieVue & { commune?: Valeurs; personnalisee?: boolean; proposition?: Valeurs | null };
const texte = (v: number | null, suffixe: string) => (v === null ? "—" : `${nombreFr(v)} ${suffixe === "ans" && v <= 1 ? "an" : suffixe}`);

/**
 * Grille de vétusté. Mode « commune » (administratrices) : la grille de base de toutes les agences.
 * Mode « agence » : chaque valeur peut être remplacée par celle de l'agence, rétablie, et les nouvelles valeurs
 * communes arrivent comme des propositions à accepter ou non (même principe que la bibliothèque de prix).
 */
export function GrilleVetuste({ initial, mode = "commune" }: { initial: Ligne[]; mode?: "commune" | "agence" }) {
  const [categories, setCategories] = useState<Ligne[]>(initial);
  const agence = mode === "agence";
  const envoyer = async (json: Record<string, unknown>) => {
    try {
      const r = await appelerApi<{ categories?: Ligne[]; grille?: Ligne[] }>("/api/bibliotheque", { method: "POST", json });
      setCategories(r.grille ?? r.categories ?? categories);
      return true;
    } catch (e) {
      toast.error(e instanceof ErreurApi ? e.message : "L'enregistrement a échoué.");
      return false;
    }
  };
  const enregistrer = (c: Ligne, champ: Champ, valeur: string) =>
    envoyer({ action: agence ? "vetuste" : "modifierCategorie", categorieId: c.id, [champ]: valeur });
  const lineaires = categories.filter((c) => c.type === "LINEAIRE");
  const propositions = agence ? lineaires.filter((c) => c.proposition) : [];
  return (
    <div className="space-y-4">
      {propositions.length > 0 && (
        <div role="status" data-testid="propositions-vetuste" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p>{propositions.length} catégorie{propositions.length > 1 ? "s ont" : " a"} de nouvelles valeurs communes proposées. Vous gardez les vôtres tant que vous ne les acceptez pas.</p>
          <div className="flex gap-2">
            <button type="button" className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground" onClick={() => void envoyer({ action: "accepterPropositionVetuste" })}>Tout accepter</button>
            <button type="button" className="rounded-md border bg-card px-3 py-1.5" onClick={() => void envoyer({ action: "refuserPropositionVetuste" })}>Tout garder</button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border bg-secondary p-4">
        <table className="w-full min-w-[720px] overflow-hidden rounded-lg bg-card text-sm">
          <thead>
            <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-3 py-2 font-medium">Catégorie</th>
              {COLONNES.map((c) => <th key={c.champ} scope="col" className="px-3 py-2 text-right font-medium">{c.titre}</th>)}
              {agence && <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {lineaires.map((c) => (
              <tr key={c.id} data-testid="categorie" className="border-b align-top last:border-0">
                <td className="px-3 py-2">
                  <p className="font-medium">{c.libelle}</p>
                  {!agence && c.modifie && <p className="text-[11px] text-muted-foreground">modifiée par une administratrice</p>}
                  {agence && c.personnalisee && <p className="text-[11px] font-medium text-accent-foreground">vos valeurs</p>}
                  {c.proposition && (
                    <p className="mt-1 text-[11px] text-amber-800">
                      Proposé : {COLONNES.map((col) => texte(c.proposition![col.champ], col.suffixe)).join(" · ")}{" "}
                      <button type="button" className="underline" onClick={() => void envoyer({ action: "accepterPropositionVetuste", categorieId: c.id })}>Accepter</button>{" "}
                      <button type="button" className="underline" onClick={() => void envoyer({ action: "refuserPropositionVetuste", categorieId: c.id })}>Garder les miennes</button>
                    </p>
                  )}
                </td>
                {COLONNES.map((col) => (
                  <td key={col.champ} className="px-3 py-2 text-right">
                    <Valeur valeur={c[col.champ]} suffixe={col.suffixe} libelle={`${col.titre} : ${c.libelle}`} enregistrer={(v) => enregistrer(c, col.champ, v)} />
                    {agence && c.personnalisee && c.commune && c.commune[col.champ] !== c[col.champ] && (
                      <p className="text-[11px] text-muted-foreground">commun : {texte(c.commune[col.champ], col.suffixe)}</p>
                    )}
                  </td>
                ))}
                {agence && (
                  <td className="px-3 py-2 text-right">
                    {c.personnalisee && (
                      <button type="button" className="text-xs text-muted-foreground underline hover:text-foreground"
                        onClick={() => void envoyer({ action: "retablirVetuste", categorieId: c.id })}>Rétablir</button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Valeur({ valeur, suffixe, libelle, enregistrer }: { valeur: number | null; suffixe: string; libelle: string; enregistrer: (v: string) => Promise<boolean> }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const valider = async () => {
    if (saisie === null) return;
    if (saisie.trim() === "" || saisie === nombreFr(valeur)) return setSaisie(null);
    if (await enregistrer(saisie)) setSaisie(null);
  };
  if (saisie === null) {
    return (
      <button type="button" onClick={() => setSaisie(nombreFr(valeur))} aria-label={`Modifier ${libelle}`}
        className="rounded px-1.5 py-0.5 tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40">
        {valeur === null ? "—" : `${nombreFr(valeur)} ${suffixe === "ans" && valeur <= 1 ? "an" : suffixe}`}
      </button>
    );
  }
  return (
    <input autoFocus inputMode="decimal" aria-label={libelle} value={saisie} onChange={(e) => setSaisie(e.target.value)} onBlur={valider}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void valider(); } if (e.key === "Escape") setSaisie(null); }}
      className={cn("h-8 w-20 rounded-md border border-input bg-card px-2 text-right text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30")} />
  );
}
