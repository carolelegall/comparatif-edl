/** Parse un nombre saisi à la française (virgule ou point, espaces/insécables, € optionnel). */
export function parserNombre(saisie: string): number | null {
  const s = saisie.replace(/[\s  ]/g, "").replace(/€/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const MOTIF_POURCENTAGE = /^\s*(\d+(?:[.,]\d{1,2})?)\s*%?\s*$/;

/** Pourcentage saisi (« 42,86 », « 60 % ») : chiffres, virgule ou point, deux décimales au plus, entre 0 et 100 ; null sinon. */
export function parserPourcentage(saisie: string): number | null {
  const m = MOTIF_POURCENTAGE.exec(saisie);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return n <= 100 ? n : null;
}

/** 100 − pct, arrondi au centième (sans bruit de virgule flottante). */
export const complementPct = (pct: number): number => Math.round((100 - pct) * 100) / 100;

export function parserMontantCentimes(saisie: string): number | null {
  const n = parserNombre(saisie);
  return n === null ? null : Math.round(n * 100);
}

const fmtEuros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function formaterEuros(centimes: number): string {
  return fmtEuros.format(centimes / 100);
}
