/** Nom de fichier à conserver : dernier segment du chemin, sans caractères de contrôle, 200 caractères max. */
export function nettoyerNomFichier(brut: string): string {
  const sansControle = brut.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
  const base = sansControle.split(/[\\/]/).pop()?.trim() ?? "";
  const nom = base === "." || base === ".." ? "" : base;
  return (nom || "document").slice(0, 200);
}
