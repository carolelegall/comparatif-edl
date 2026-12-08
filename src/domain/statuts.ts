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
