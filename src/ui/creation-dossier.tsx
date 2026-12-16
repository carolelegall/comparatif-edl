"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sessionPerdue } from "./api-dossier";
import { ProgressionAnalyse } from "./progression-analyse";
import { ZoneDepot } from "./zone-depot";

/** Création d'un dossier : dépôt des deux états des lieux puis suivi de l'analyse. */
export function CreationDossier() {
  const [entree, setEntree] = useState<File[]>([]);
  const [sortie, setSortie] = useState<File[]>([]);
  const [depot, setDepot] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [dossierId, setDossierId] = useState<string | null>(null);

  if (dossierId) return <ProgressionAnalyse dossierId={dossierId} />;

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setEnvoi(true);
    const corps = new FormData();
    for (const f of entree) corps.append("entree", f);
    for (const f of sortie) corps.append("sortie", f);
    if (depot.trim()) corps.append("depot", depot.trim());
    try {
      const rep = await fetch("/api/dossiers", { method: "POST", body: corps });
      if (rep.status === 401) return sessionPerdue();
      const json = await rep.json().catch(() => null);
      if (rep.ok && json?.id) return setDossierId(json.id);
      setErreur(json?.erreur ?? "Le dossier n'a pas pu être créé. Réessayez.");
    } catch {
      setErreur("L'envoi a échoué. Vérifiez votre connexion et réessayez.");
    }
    setEnvoi(false);
  }

  return (
    <form data-fond-blanc onSubmit={soumettre} className="space-y-8">
      <div className="space-y-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Dossiers
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nouveau dossier</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Déposez les états des lieux d&apos;entrée et de sortie, nous préparons la comparaison.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <ZoneDepot titre="État des lieux d'entrée" fichiers={entree} onChange={setEntree} desactive={envoi} />
        <ZoneDepot titre="État des lieux de sortie" fichiers={sortie} onChange={setSortie} desactive={envoi} />
      </div>

      <div className="space-y-1.5 rounded-xl border bg-secondary p-5 md:max-w-sm">
        <label htmlFor="depot" className="text-sm font-medium">
          Dépôt de garantie (€) <span className="font-normal text-muted-foreground">facultatif</span>
        </label>
        <Input id="depot" inputMode="decimal" placeholder="800" value={depot} onChange={(e) => setDepot(e.target.value)} disabled={envoi} />
      </div>

      {erreur && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {erreur}
        </p>
      )}

      <div>
        <Button type="submit" size="lg" disabled={envoi || entree.length === 0 || sortie.length === 0}>
          {envoi && <Loader2 className="animate-spin" aria-hidden />}
          Lancer l&apos;analyse
        </Button>
      </div>
    </form>
  );
}
