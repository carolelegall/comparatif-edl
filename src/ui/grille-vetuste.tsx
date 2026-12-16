"use client";

import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { CategorieVue } from "@/src/bibliotheque/edition";
import { appelerApi, ErreurApi } from "./api-dossier";

type Champ = "dureeVieAns" | "franchiseAns" | "tauxAnnuel" | "partResiduelle";
const COLONNES: { champ: Champ; titre: string; suffixe: string }[] = [
  { champ: "dureeVieAns", titre: "Durée de vie", suffixe: "ans" },
  { champ: "franchiseAns", titre: "Franchise", suffixe: "ans" },
  { champ: "tauxAnnuel", titre: "Usure par an", suffixe: "%" },
  { champ: "partResiduelle", titre: "Part résiduelle", suffixe: "%" },
];
const nombreFr = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

/** Grille de vétusté (administratrices) : chaque valeur se modifie d'un clic ; s'applique aux nouvelles analyses. */
export function GrilleVetuste({ initial }: { initial: CategorieVue[] }) {
  const [categories, setCategories] = useState(initial);
  const enregistrer = async (c: CategorieVue, champ: Champ, valeur: string) => {
    try {
      const r = await appelerApi<{ categories: CategorieVue[] }>("/api/bibliotheque", { method: "POST", json: { action: "modifierCategorie", categorieId: c.id, [champ]: valeur } });
      setCategories(r.categories);
      return true;
    } catch (e) {
      toast.error(e instanceof ErreurApi ? e.message : "L'enregistrement a échoué.");
      return false;
    }
  };
  const lineaires = categories.filter((c) => c.type === "LINEAIRE");
  return (
    <div className="overflow-x-auto rounded-xl border bg-secondary p-4">
      <table className="w-full min-w-[720px] overflow-hidden rounded-lg bg-card text-sm">
        <thead>
          <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">Catégorie</th>
            {COLONNES.map((c) => <th key={c.champ} scope="col" className="px-3 py-2 text-right font-medium">{c.titre}</th>)}
          </tr>
        </thead>
        <tbody>
          {lineaires.map((c) => (
            <tr key={c.id} data-testid="categorie" className="border-b last:border-0">
              <td className="px-3 py-2">
                <p className="font-medium">{c.libelle}</p>
                {c.modifie && <p className="text-[11px] text-muted-foreground">modifiée par une administratrice</p>}
              </td>
              {COLONNES.map((col) => (
                <td key={col.champ} className="px-3 py-2 text-right">
                  <Valeur valeur={c[col.champ]} suffixe={col.suffixe} libelle={`${col.titre} : ${c.libelle}`} enregistrer={(v) => enregistrer(c, col.champ, v)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
