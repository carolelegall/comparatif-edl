/**
 * Détail de la ligne de ménage : les éléments retenus pièce par pièce, avec leur temps. L'agence peut retirer un élément
 * (par exemple déjà visible sur les photos d'entrée) : le total d'heures et le texte des travaux sont alors recalculés,
 * toujours plafonnés au temps maximum de la pièce.
 */

export type ElementMenage = {
  /** Texte de l'élément tel qu'il apparaît dans les travaux, par exemple « four : graisse (40 min) ». */
  texte: string;
  minutes: number;
  retire: boolean;
};

export type PieceMenage = { piece: string; plafondMinutes: number | null; elements: ElementMenage[] };

export type DetailMenage = { pieces: PieceMenage[] };

/** Durée lisible : « 40 min », « 1 h », « 1 h 05 ». */
export function duree(heures: number): string {
  const minutes = Math.round(heures * 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

const TEMPS = /\(\s*(\d+(?:[.,]\d+)?)\s*min(?:utes?)?\s*\)/g;
const SEPARATEURS = /^[\s;,.]+|[\s;,.]+$/g;

/**
 * Découpe les travaux d'une ligne de ménage de l'IA (« four : graisse (40 min) ; sols (20 min) ») en éléments.
 * Sans temps lisible, toute la ligne devient un seul élément, avec le temps de la ligne.
 */
export function decouperTravaux(travaux: string, heures: number): ElementMenage[] {
  const elements: ElementMenage[] = [];
  let debut = 0;
  for (const m of travaux.matchAll(TEMPS)) {
    const fin = m.index + m[0].length;
    const morceau = travaux.slice(debut, fin);
    const texte = morceau.replace(SEPARATEURS, "");
    if (texte) elements.push({ texte, minutes: Number(m[1].replace(",", ".")), retire: false });
    debut = fin;
  }
  const reste = travaux.slice(debut).replace(SEPARATEURS, "");
  const totalMinutes = Math.round(heures * 60);
  if (elements.length === 0) return [{ texte: travaux.trim(), minutes: totalMinutes, retire: false }];
  if (reste) {
    const deja = elements.reduce((t, e) => t + e.minutes, 0);
    elements.push({ texte: reste, minutes: Math.max(0, totalMinutes - deja), retire: false });
  }
  return elements;
}

const arrondi4 = (x: number) => Math.round(x * 10000) / 10000;

/** Total d'heures et texte des travaux, à partir des éléments non retirés (pièce plafonnée à son temps maximum). */
export function calculerMenage(detail: DetailMenage): { heures: number; travaux: string } {
  let total = 0;
  const lignes: string[] = [];
  for (const p of detail.pieces) {
    const gardes = p.elements.filter((e) => !e.retire);
    if (gardes.length === 0) continue;
    const heures = gardes.reduce((t, e) => t + e.minutes, 0) / 60;
    const texte = gardes.map((e) => e.texte).join(" ; ");
    const plafond = p.plafondMinutes === null ? null : p.plafondMinutes / 60;
    if (plafond !== null && heures > plafond) {
      total += plafond;
      lignes.push(`${p.piece} (${duree(plafond)}) : nettoyage de la pièce, temps maximum de la pièce — ${texte}`);
    } else {
      total += heures;
      lignes.push(`${p.piece} (${duree(heures)}) : ${texte}`);
    }
  }
  const heures = arrondi4(total);
  return { heures, travaux: `Ménage : ${duree(heures)} au total.${lignes.length ? ` ${lignes.join(" ; ")}` : " Aucun élément retenu."}` };
}

/** Retire ou remet un élément ; null si l'élément n'existe pas. */
export function basculerElement(detail: DetailMenage, piece: number, element: number, retire: boolean): DetailMenage | null {
  const e = detail.pieces[piece]?.elements[element];
  if (!e) return null;
  return {
    pieces: detail.pieces.map((p, i) =>
      i !== piece ? p : { ...p, elements: p.elements.map((x, j) => (j === element ? { ...x, retire } : x)) },
    ),
  };
}

/** Texte de l'élément sans son temps : « four : graisse (40 min) » → « four : graisse ». */
export function texteSansTemps(texte: string): string {
  return texte.replace(TEMPS, "").replace(SEPARATEURS, "").replace(/\s{2,}/g, " ");
}

/** Change le temps d'un élément (en minutes) ; le texte reprend le nouveau temps. null si l'élément n'existe pas. */
export function modifierTempsElement(detail: DetailMenage, piece: number, element: number, minutes: number): DetailMenage | null {
  const e = detail.pieces[piece]?.elements[element];
  if (!e) return null;
  const texte = `${texteSansTemps(e.texte)} (${minutes} min)`;
  return {
    pieces: detail.pieces.map((p, i) =>
      i !== piece ? p : { ...p, elements: p.elements.map((x, j) => (j === element ? { ...x, minutes, texte } : x)) },
    ),
  };
}

/**
 * Ajoute un élément au ménage (texte saisi par l'agence et temps en minutes), à la suite de sa pièce ; une nouvelle pièce
 * est créée avec son temps maximum (`plafondMinutes`, null si la pièce n'en a pas).
 */
export function ajouterElementMenage(
  detail: DetailMenage,
  e: { piece: string; texte: string; minutes: number },
  plafondMinutes: number | null,
): DetailMenage {
  const piece = e.piece.trim();
  const element: ElementMenage = { texte: `${e.texte.trim()} (${e.minutes} min)`, minutes: e.minutes, retire: false };
  const i = detail.pieces.findIndex((p) => p.piece.toLowerCase() === piece.toLowerCase());
  if (i === -1) return { pieces: [...detail.pieces, { piece, plafondMinutes, elements: [element] }] };
  return { pieces: detail.pieces.map((p, j) => (j === i ? { ...p, elements: [...p.elements, element] } : p)) };
}

/** Lit un détail enregistré en base (JSON) ; null s'il est absent ou mal formé. */
export function lireDetailMenage(v: unknown): DetailMenage | null {
  if (!v || typeof v !== "object" || !Array.isArray((v as DetailMenage).pieces)) return null;
  const pieces = (v as DetailMenage).pieces;
  const ok = pieces.every(
    (p) =>
      typeof p?.piece === "string" &&
      (p.plafondMinutes === null || typeof p.plafondMinutes === "number") &&
      Array.isArray(p.elements) &&
      p.elements.every((e) => typeof e?.texte === "string" && typeof e.minutes === "number" && typeof e.retire === "boolean"),
  );
  return ok ? { pieces } : null;
}
