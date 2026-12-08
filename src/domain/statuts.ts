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

/** Au-delà de cette durée, une analyse « en cours » est considérée comme interrompue. */
export const DELAI_ANALYSE_PERIMEE_MS = 15 * 60_000;
export const MESSAGE_ANALYSE_INTERROMPUE = "L'analyse a été interrompue. Relancez-la.";

/** État d'analyse à afficher : une analyse EN_COURS trop ancienne (ou sans date de début) vaut ECHEC. */
export function etatAnalyseEffectif(
  d: { analyse: Analyse; erreurAnalyse: string | null; analyseDebutLe: Date | null },
  maintenant: Date = new Date(),
): { analyse: Analyse; erreurAnalyse: string | null } {
  if (d.analyse === "EN_COURS" && (!d.analyseDebutLe || maintenant.getTime() - d.analyseDebutLe.getTime() > DELAI_ANALYSE_PERIMEE_MS)) {
    return { analyse: "ECHEC", erreurAnalyse: MESSAGE_ANALYSE_INTERROMPUE };
  }
  return { analyse: d.analyse, erreurAnalyse: d.erreurAnalyse };
}
