import { DELAI_ANALYSE_PERIMEE_MS } from "@/src/taches/limites";

export type Statut = "A_TRAITER" | "EN_COURS" | "VALIDE";
export type Analyse = "EN_ATTENTE" | "EN_COURS" | "TERMINEE" | "ECHEC";

/** À l'ouverture d'un dossier analysé, « à traiter » passe « en cours ». */
export function statutApresOuverture(s: Statut, analyse: Analyse): Statut {
  return s === "A_TRAITER" && analyse === "TERMINEE" ? "EN_COURS" : s;
}

/** Bascule validé ↔ en cours (un dossier validé peut être rouvert). */
export function basculerValidation(s: Statut): Statut {
  return s === "VALIDE" ? "EN_COURS" : "VALIDE";
}

/** Au-delà de ce délai (voir `src/taches/limites.ts`), une analyse « en cours » est considérée comme interrompue. */
export { DELAI_ANALYSE_PERIMEE_MS };
export const MESSAGE_ANALYSE_INTERROMPUE = "L'analyse a été interrompue. Relancez-la.";
export const MESSAGE_ANALYSE_NON_DEMARREE = "L'analyse n'a pas pu démarrer. Relancez-la.";

/**
 * État d'analyse à afficher : une analyse EN_COURS trop ancienne (ou sans date de début) vaut ECHEC ;
 * une demande EN_ATTENTE jamais prise en charge depuis plus de DELAI_ANALYSE_PERIMEE_MS aussi.
 */
export function etatAnalyseEffectif(
  d: { analyse: Analyse; erreurAnalyse: string | null; analyseDebutLe: Date | null; analyseDemandeeLe?: Date | null },
  maintenant: Date = new Date(),
): { analyse: Analyse; erreurAnalyse: string | null } {
  if (d.analyse === "EN_COURS" && (!d.analyseDebutLe || maintenant.getTime() - d.analyseDebutLe.getTime() > DELAI_ANALYSE_PERIMEE_MS)) {
    return { analyse: "ECHEC", erreurAnalyse: MESSAGE_ANALYSE_INTERROMPUE };
  }
  if (d.analyse === "EN_ATTENTE" && d.analyseDemandeeLe && maintenant.getTime() - d.analyseDemandeeLe.getTime() > DELAI_ANALYSE_PERIMEE_MS) {
    return { analyse: "ECHEC", erreurAnalyse: MESSAGE_ANALYSE_NON_DEMARREE };
  }
  return { analyse: d.analyse, erreurAnalyse: d.erreurAnalyse };
}
