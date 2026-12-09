/** Parse un nombre saisi à la française (virgule ou point, espaces/insécables, € optionnel). */
export function parserNombre(saisie: string): number | null {
  const s = saisie.replace(/[\s  ]/g, "").replace(/€/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Pourcentage saisi (« 42,86 ») : entre 0 et 100, deux décimales au plus ; null sinon. */
export function parserPourcentage(saisie: string): number | null {
  const n = parserNombre(saisie);
  if (n === null || n > 100) return null;
  return Math.abs(Math.round(n * 100) / 100 - n) < 1e-9 ? Math.round(n * 100) / 100 : null;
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
