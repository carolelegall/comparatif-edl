"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formaterEuros, parserMontantCentimes } from "@/src/domain/nombres";
import type { RetenueVue } from "@/src/dossiers/vue";

type Props = {
  retenues: RetenueVue[];
  ajouter: (libelle: string, montant: string) => Promise<boolean>;
  supprimer: (id: string) => void;
};

/** Autres retenues : lignes libres (libellé + montant), reprises dans le courrier. */
export function AutresRetenues({ retenues, ajouter, supprimer }: Props) {
  const [libelle, setLibelle] = useState("");
  const [montant, setMontant] = useState("");
  const [erreur, setErreur] = useState("");

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    const c = parserMontantCentimes(montant);
    if (!libelle.trim()) return setErreur("Saisissez un libellé.");
    if (c === null || c <= 0 || c > 100_000_000) return setErreur("Montant invalide : saisissez un nombre supérieur à 0, par exemple 300,00.");
    setErreur("");
    if (await ajouter(libelle.trim(), montant)) {
      setLibelle("");
      setMontant("");
    }
  }

  return (
    <section data-testid="autres-retenues" aria-labelledby="titre-retenues" className="space-y-3 rounded-xl border bg-secondary p-5">
      <div>
        <h2 id="titre-retenues" className="text-lg font-semibold tracking-tight">Autres retenues</h2>
        <p className="text-sm text-muted-foreground">Loyers ou charges impayés, provision en attente de régularisation… Reprises dans le courrier.</p>
      </div>
      {retenues.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card">
          {retenues.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{r.libelle}</span>
              <span className="font-medium tabular-nums">{formaterEuros(r.montantCentimes)}</span>
              <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Supprimer la retenue ${r.libelle}`} onClick={() => supprimer(r.id)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={soumettre} className="flex flex-wrap items-start gap-2" noValidate>
        <Input aria-label="Libellé" placeholder="Libellé (ex. Loyer impayé)" maxLength={200} value={libelle} onChange={(e) => setLibelle(e.target.value)} className="min-w-56 flex-1" />
        <Input aria-label="Montant" placeholder="Montant (€)" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} className="w-36" />
        <Button type="submit" variant="outline">Ajouter</Button>
        {erreur && <p role="alert" className="basis-full text-sm text-destructive">{erreur}</p>}
      </form>
    </section>
  );
}
