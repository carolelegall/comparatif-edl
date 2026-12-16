const fmtJour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });

/** `Imputations-<adresse>-<date>.pdf` : adresse en ASCII (accents retirés, le reste en tirets, 60 caractères), date du jour à Paris. */
export function nomFichierPdf(adresse: string | null, maintenant: Date = new Date(), prefixe = "Imputations"): string {
  const slug = (adresse ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return `${prefixe}-${slug || "dossier"}-${fmtJour.format(maintenant)}.pdf`;
}

/** En-tête Content-Disposition avec `filename` (ASCII) et `filename*` (UTF-8). */
export function contentDispositionPdf(nom: string): string {
  return `attachment; filename="${nom.replace(/["\\]/g, "")}"; filename*=UTF-8''${encodeURIComponent(nom)}`;
}
