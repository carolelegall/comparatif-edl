import { piecePropre } from "@/src/domain/pieces";
import type { Comparaison } from "@/src/ia/schemas";
import type { PointSecuriteVue } from "./vue";

export type Constat = Comparaison["constats"][number];

/** Suivi d'un point : clé « 0 », « 1 »… pour les points de l'IA ; « m-… » pour les points ajoutés par l'agence. */
export type SuiviPoint = {
  commentaire?: string;
  alterations?: string[];
  ligneId?: string;
  /** Point ajouté par l'agence : catégorie et pièce (localisation). */
  manuel?: { categorie: string; piece: string; creeLe: string };
};
export type Suivi = Record<string, SuiviPoint>;

/** Constats rapides proposés à l'agence (plusieurs possibles : un détecteur absent, un autre qui ne fonctionne pas…). */
export const ALTERATIONS_SECURITE = ["Absent", "Déposé", "Ne fonctionne pas", "Date NC", "Entretien non justifié"] as const;

/** Catégories des points de sécurité (liste de l'administratrice). */
export const CATEGORIES_SECURITE = [
  "DAAF", "Électricité", "Gaz", "Plomberie", "Ventilation", "Garde-corps", "Escaliers", "Fenêtres", "Murs", "Sol", "Plafonds", "Communs",
  "Chaudière gaz", "PAC", "Climatisation", "Ramonage",
] as const;

/** Constats de sécurité repérés par l'IA (détecteur de fumée, prise arrachée…), dans l'ordre de l'analyse. */
export function constatsSecurite(resultatIA: unknown): Constat[] {
  const hors = (resultatIA as { horsTableau?: unknown } | null)?.horsTableau;
  if (!Array.isArray(hors)) return [];
  return hors.filter((k): k is Constat => !!k && typeof k === "object" && (k as Constat).type === "SECURITE" && typeof (k as Constat).element === "string");
}

export function lireSuivi(v: unknown): Suivi {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Suivi) : {};
}

const textes = (v: unknown) => (Array.isArray(v) ? v.filter((a): a is string => typeof a === "string") : []);

/** Points de sécurité prêts pour l'écran : ceux de l'IA, puis ceux ajoutés par l'agence (dans l'ordre d'ajout). */
export function pointsSecurite(resultatIA: unknown, suiviSecurite: unknown, ligneIds: Set<string>): PointSecuriteVue[] {
  const suivi = lireSuivi(suiviSecurite);
  const ligne = (s: SuiviPoint) => (s.ligneId && ligneIds.has(s.ligneId) ? s.ligneId : null);
  const ia: PointSecuriteVue[] = constatsSecurite(resultatIA).map((k, index) => {
    const s = suivi[String(index)] ?? {};
    return {
      cle: String(index), manuel: false, categorie: null, piece: piecePropre(k.piece), element: k.element,
      constat: k.observationSortie || k.etatSortieLibelle || k.travaux,
      commentaire: s.commentaire ?? "", alterations: textes(s.alterations), ligneId: ligne(s),
    };
  });
  const manuels: PointSecuriteVue[] = Object.entries(suivi)
    .filter(([cle, s]) => cle.startsWith("m-") && s.manuel)
    .sort(([, a], [, b]) => a.manuel!.creeLe.localeCompare(b.manuel!.creeLe))
    .map(([cle, s]) => ({
      cle, manuel: true, categorie: s.manuel!.categorie, piece: s.manuel!.piece, element: s.manuel!.categorie, constat: "",
      commentaire: s.commentaire ?? "", alterations: textes(s.alterations), ligneId: ligne(s),
    }));
  return [...ia, ...manuels];
}
