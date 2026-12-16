import { dureeAnsMoisJours, formaterAnsMoisJours } from "@/src/domain/duree";
import type { LigneVue } from "@/src/dossiers/vue";

export const formaterPct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

/** Durée d'occupation en années, mois et jours : « 5 ans, 2 mois et 3 jours » (demande de l'administratrice). */
export function formaterDuree(entree: Date | null, sortie: Date | null): string | null {
  const d = dureeAnsMoisJours(entree, sortie);
  return d ? formaterAnsMoisJours(d) : null;
}

/** Montant envoyé à l'API (« 12.50 » : accepté par le même analyseur que les saisies françaises). */
export const centimesVersTexte = (centimes: number) => (centimes / 100).toFixed(2);
/** Montant tel qu'on le propose à la saisie : « 12,50 ». */
export const centimesVersSaisie = (centimes: number) => centimesVersTexte(centimes).replace(".", ",");
export const nombreVersSaisie = (n: number) => String(n).replace(".", ",");

/** Pourquoi une ligne est « à vérifier » (la base ne garde pas la cause : on la déduit de la ligne). */
export function raisonsAVerifier(l: LigneVue): string[] {
  const r: string[] = [];
  if (l.etatEntree === "NC") r.push("L'état d'entrée n'a pas été constaté : la vétusté est calculée comme pour un bon état.");
  if (l.origine === "ESTIME_IA") r.push("Prix estimé par l'IA : ce poste n'est pas dans la bibliothèque.");
  if (!l.surDevis && l.prixUnitaireCentimes === null) r.push("Prix à renseigner.");
  if (l.categorieCode === "DEFAUT") r.push("Catégorie de vétusté par défaut (valeurs de la quincaillerie : 10 ans, franchise 2 ans, 10 %/an, 20 % minimum).");
  if (r.length === 0) r.push("Ligne à contrôler (lecture incertaine de l'état des lieux, ou marquée comme non vérifiée).");
  return r;
}
