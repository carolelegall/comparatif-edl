/** Parse un nombre saisi à la française (virgule ou point, espaces/insécables, € optionnel). */
export function parserNombre(saisie: string): number | null {
  const s = saisie.replace(/[\s  ]/g, "").replace(/€/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parserMontantCentimes(saisie: string): number | null {
  const n = parserNombre(saisie);
  return n === null ? null : Math.round(n * 100);
}

const fmtEuros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function formaterEuros(centimes: number): string {
  return fmtEuros.format(centimes / 100);
}
