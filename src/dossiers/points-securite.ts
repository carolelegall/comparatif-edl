import type { Comparaison } from "@/src/ia/schemas";
import type { PointSecuriteVue } from "./vue";

type Constat = Comparaison["constats"][number];
export type Suivi = Record<string, { commentaire?: string; alterations?: string[]; ligneId?: string }>;

/** Constats rapides proposés à l'agence (plusieurs possibles : un détecteur absent, un autre qui ne fonctionne pas…). */
export const ALTERATIONS_SECURITE = ["Absent", "Déposé", "Ne fonctionne pas", "Date NC"] as const;

/** Constats de sécurité repérés par l'IA (détecteur de fumée, prise arrachée…), dans l'ordre de l'analyse. */
export function constatsSecurite(resultatIA: unknown): Constat[] {
  const hors = (resultatIA as { horsTableau?: unknown } | null)?.horsTableau;
  if (!Array.isArray(hors)) return [];
  return hors.filter((k): k is Constat => !!k && typeof k === "object" && (k as Constat).type === "SECURITE" && typeof (k as Constat).element === "string");
}

export function lireSuivi(v: unknown): Suivi {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Suivi) : {};
}

/** Points de sécurité prêts pour l'écran : constat, commentaire de l'agence, ligne créée (si elle existe encore). */
export function pointsSecurite(resultatIA: unknown, suiviSecurite: unknown, ligneIds: Set<string>): PointSecuriteVue[] {
  const suivi = lireSuivi(suiviSecurite);
  return constatsSecurite(resultatIA).map((k, index) => {
    const s = suivi[String(index)] ?? {};
    return {
      index,
      piece: k.piece,
      element: k.element,
      constat: k.observationSortie || k.etatSortieLibelle || k.travaux,
      travaux: k.travaux,
      commentaire: s.commentaire ?? "",
      alterations: Array.isArray(s.alterations) ? s.alterations.filter((a): a is string => typeof a === "string") : [],
      ligneId: s.ligneId && ligneIds.has(s.ligneId) ? s.ligneId : null,
    };
  });
}

