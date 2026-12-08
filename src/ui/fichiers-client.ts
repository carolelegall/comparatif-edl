export const TAILLE_MAX_FICHIER = 50 * 1024 * 1024;
export const MAX_FICHIERS_ZONE = 10;
export const MSG_FORMAT_REFUSE = "Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

export const MSG_TROP_VOLUMINEUX =
  "Fichier trop volumineux (plus de 50 Mo). Découpez le PDF en plusieurs parties : vous pouvez déposer jusqu'à 10 fichiers par zone.";

/** Pré-contrôle côté navigateur (le serveur vérifie les octets et reste seul juge) : message de refus ou null. */
export function refusFichier(f: { name: string; type: string; size: number }): string | null {
  if (f.size === 0 || !EXTENSIONS.test(f.name) || (f.type !== "" && !TYPES.includes(f.type))) return MSG_FORMAT_REFUSE;
  if (f.size > TAILLE_MAX_FICHIER) return MSG_TROP_VOLUMINEUX;
  return null;
}

export function fichierAcceptable(f: { name: string; type: string; size: number }): boolean {
  return refusFichier(f) === null;
}

export function formaterTaille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}
