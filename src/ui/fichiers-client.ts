export const TAILLE_MAX_FICHIER = 50 * 1024 * 1024;
export const MAX_FICHIERS_ZONE = 10;
export const MSG_FORMAT_REFUSE = "Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

/** Pré-contrôle côté navigateur (le serveur vérifie les octets et reste seul juge). */
export function fichierAcceptable(f: { name: string; type: string; size: number }): boolean {
  if (f.size > TAILLE_MAX_FICHIER || f.size === 0) return false;
  if (!EXTENSIONS.test(f.name)) return false;
  return f.type === "" || TYPES.includes(f.type);
}

export function formaterTaille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}
