export const TAILLE_MAX_OCTETS = 50 * 1024 * 1024;

export type ResultatVerification =
  | { ok: true; mime: "application/pdf" | "image/jpeg" | "image/png" }
  | { ok: false; raison: "TYPE" | "TAILLE" };

const SIGNATURES: { mime: "application/pdf" | "image/jpeg" | "image/png"; octets: number[] }[] = [
  { mime: "application/pdf", octets: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: "image/jpeg", octets: [0xff, 0xd8, 0xff] },
  { mime: "image/png", octets: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

export type MimeAccepte = "application/pdf" | "image/jpeg" | "image/png";
/** Longueur minimale de l'en-tête nécessaire pour reconnaître un type (signature PNG = 8 octets). */
export const OCTETS_SIGNATURE = 8;

/** Type reconnu d'après les premiers octets (au moins `OCTETS_SIGNATURE` si disponibles), sinon null. */
export function typeDepuisSignature(tete: Buffer): MimeAccepte | null {
  for (const { mime, octets } of SIGNATURES) {
    if (tete.length >= octets.length && octets.every((o, i) => tete[i] === o)) return mime;
  }
  return null;
}

/** Contrôle la taille (en premier) puis le type d'après les premiers octets, jamais l'extension. */
export function verifierFichier(data: Buffer): ResultatVerification {
  if (data.length > TAILLE_MAX_OCTETS) return { ok: false, raison: "TAILLE" };
  const mime = typeDepuisSignature(data);
  return mime ? { ok: true, mime } : { ok: false, raison: "TYPE" };
}
