"use client";

import { AlertCircle, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { appelerApi, ErreurApi, sessionPerdue } from "./api-dossier";
import { delaiInterrogation } from "./delai-interrogation";
import { SupprimerDossier } from "./supprimer-dossier";

type Etape = "LECTURE_ENTREE" | "LECTURE_SORTIE" | "COMPARAISON";
type Etat = { etat: "EN_ATTENTE" | "EN_COURS" | "TERMINEE" | "ECHEC"; etape: Etape | null; erreur: string | null };

const ETAPES: { code: Etape; libelle: string }[] = [
  { code: "LECTURE_ENTREE", libelle: "Lecture de l'entrée" },
  { code: "LECTURE_SORTIE", libelle: "Lecture de la sortie" },
  { code: "COMPARAISON", libelle: "Comparaison" },
];

/** Écran de progression : interroge l'état toutes les 3 s et ouvre le dossier à la fin. */
export function ProgressionAnalyse({ dossierId }: { dossierId: string }) {
  const router = useRouter();
  const [etat, setEtat] = useState<Etat>({ etat: "EN_ATTENTE", etape: null, erreur: null });
  const [relance, setRelance] = useState(0); // change à chaque relance pour redémarrer l'interrogation
  const [erreurRelance, setErreurRelance] = useState("");
  const [envoiRelance, setEnvoiRelance] = useState(false);
  const [absent, setAbsent] = useState(false); // dossier supprimé (autre poste, autre onglet)
  const [connexionPerdue, setConnexionPerdue] = useState(false);
  const [supprime, setSupprime] = useState(false);
  const echec = etat.etat === "ECHEC";

  useEffect(() => {
    let actif = true;
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    let echecs = 0;
    async function interroger() {
      try {
        const rep = await fetch(`/api/dossiers/${dossierId}/etat`, { cache: "no-store" });
        if (!actif) return;
        if (rep.status === 401) return sessionPerdue();
        if (rep.status === 404) return setAbsent(true); // plus d'interrogation : le dossier n'existe plus
        if (rep.ok) {
          const e: Etat = await rep.json();
          if (!actif) return;
          echecs = 0;
          setConnexionPerdue(false);
          setEtat(e);
          if (e.etat === "TERMINEE") return router.push(`/dossiers/${dossierId}`);
          if (e.etat === "ECHEC") return; // plus d'interrogation tant qu'on ne relance pas
        } else {
          echecs++;
          setConnexionPerdue(true);
        }
      } catch {
        if (!actif) return;
        echecs++;
        setConnexionPerdue(true);
      }
      if (actif) minuteur = setTimeout(interroger, delaiInterrogation(echecs));
    }
    void interroger();
    return () => {
      actif = false;
      clearTimeout(minuteur);
    };
  }, [dossierId, router, relance]);

  async function supprimer() {
    try {
      await appelerApi(`/api/dossiers/${dossierId}`, { method: "DELETE" });
    } catch (e) {
      // Déjà supprimé ailleurs (404) : même résultat. Session perdue (401) : redirection déjà lancée.
      if (!(e instanceof ErreurApi && e.status === 404)) {
        if (!(e instanceof ErreurApi && e.status === 401)) toast.error(`La suppression a échoué. ${e instanceof Error ? e.message : ""}`.trim());
        return;
      }
    }
    setSupprime(true);
    router.push("/");
    router.refresh();
  }

  async function relancer(inverser = false) {
    setErreurRelance("");
    setEnvoiRelance(true);
    try {
      const rep = await fetch(`/api/dossiers/${dossierId}/${inverser ? "inverser" : "relancer"}`, { method: "POST" });
      if (rep.status === 409) {
        // L'analyse a repris entre-temps (nouvelle tentative automatique) : on reprend le suivi.
        setEtat({ etat: "EN_ATTENTE", etape: null, erreur: null });
        setRelance((n) => n + 1);
        return;
      }
      if (!rep.ok) {
        const corps = await rep.json().catch(() => null);
        setErreurRelance(corps?.erreur ?? "La relance a échoué. Réessayez.");
        return;
      }
      setEtat({ etat: "EN_ATTENTE", etape: null, erreur: null });
      setRelance((n) => n + 1);
    } catch {
      setErreurRelance("La relance a échoué. Réessayez.");
    } finally {
      setEnvoiRelance(false);
    }
  }

  if (absent) {
    return (
      <div data-fond-blanc className="mx-auto w-full max-w-xl rounded-xl border bg-secondary p-8" role="status">
        <h1 className="text-xl font-semibold tracking-tight">Ce dossier n&apos;existe plus.</h1>
        <Button asChild className="mt-6"><Link href="/">Retour aux dossiers</Link></Button>
      </div>
    );
  }

  const indexActif = echec ? -1 : etat.etat === "EN_COURS" && etat.etape ? ETAPES.findIndex((e) => e.code === etat.etape) : 0;

  return (
    <div data-fond-blanc className="mx-auto w-full max-w-xl rounded-xl border bg-secondary p-8" aria-live="polite">
      <h1 className="text-xl font-semibold tracking-tight">
        {echec ? "L'analyse n'a pas abouti" : "Analyse en cours…"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {echec ? "Aucun document n'est perdu : vous pouvez relancer l'analyse." : "Cela prend en général 5 à 15 minutes selon la taille des documents. Vous pouvez laisser cette page ouverte ou revenir plus tard."}
      </p>

      {echec ? (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{etat.erreur ?? "Une erreur est survenue pendant l'analyse."}</p>
        </div>
      ) : (
        <ol className="mt-6 space-y-3">
          {ETAPES.map((e, i) => {
            const fait = i < indexActif;
            const courant = i === indexActif;
            return (
              <li key={e.code} className="flex items-center gap-3 text-sm" aria-current={courant ? "step" : undefined}>
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border",
                    fait && "border-primary bg-primary text-primary-foreground",
                    courant && "border-primary bg-accent text-accent-foreground",
                    !fait && !courant && "text-muted-foreground",
                  )}
                >
                  {fait ? <Check className="size-4" aria-hidden /> : courant ? <Loader2 className="size-4 animate-spin" aria-hidden /> : i + 1}
                </span>
                <span className={cn(!fait && !courant && "text-muted-foreground", courant && "font-medium")}>{i === 0 && etat.etat === "EN_ATTENTE" ? "En attente…" : e.libelle}</span>
                {fait && <span className="sr-only">(terminée)</span>}
              </li>
            );
          })}
        </ol>
      )}

      {connexionPerdue && !echec && (
        <p role="status" data-testid="connexion-perdue" className="mt-4 flex items-center gap-2 text-sm text-amber-800">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Connexion au serveur perdue, nouvel essai…
        </p>
      )}

      {echec && (
        <div className="mt-6 space-y-2">
          <div className="flex flex-wrap gap-2">
            {/* Entrée et sortie déposées à l'envers : les remettre dans le bon sens d'un clic. */}
            {etat.erreur?.startsWith("L'état des lieux d'entrée et celui de sortie semblent inversés") && (
              <Button onClick={() => relancer(true)} disabled={envoiRelance}>
                {envoiRelance ? <Loader2 className="animate-spin" aria-hidden /> : null}
                Inverser l&apos;entrée et la sortie, puis relancer
              </Button>
            )}
            <Button variant={etat.erreur?.startsWith("L'état des lieux d'entrée et celui de sortie semblent inversés") ? "outline" : "default"} onClick={() => relancer()} disabled={envoiRelance}>
              {envoiRelance ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Relancer
            </Button>
          </div>
          {erreurRelance && <p role="alert" className="text-sm text-destructive">{erreurRelance}</p>}
        </div>
      )}

      {!supprime && (
        <div className="mt-8">
          <SupprimerDossier supprimer={supprimer} discret={!echec} />
        </div>
      )}
    </div>
  );
}
