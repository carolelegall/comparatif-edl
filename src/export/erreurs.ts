/** Message d'erreur sans adresse complète : une erreur Playwright cite l'URL chargée, donc le jeton ou la signature en cours de validité. */
export function messageSansJeton(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  return message
    .replace(/(https?:\/\/[^\s?#"'`)]*)[?#][^\s"'`)]*/g, "$1?…")
    .replace(/\b(jeton|sig|token)=[^&\s"'`)]*/gi, "$1=…");
}
