export const TAILLE_MAX_OCTETS = 50 * 1024 * 1024;

export type ResultatVerification =
  | { ok: true; mime: "application/pdf" | "image/jpeg" | "image/png" }
  | { ok: false; raison: "TYPE" | "TAILLE" };

const SIGNATURES: { mime: "application/pdf" | "image/jpeg" | "image/png"; octets: number[] }[] = [
  { mime: "application/pdf", octets: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: "image/jpeg", octets: [0xff, 0xd8, 0xff] },
  { mime: "image/png", octets: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

/** Contrôle la taille (en premier) puis le type d'après les premiers octets, jamais l'extension. */
export function verifierFichier(data: Buffer): ResultatVerification {
  if (data.length > TAILLE_MAX_OCTETS) return { ok: false, raison: "TAILLE" };
  for (const { mime, octets } of SIGNATURES) {
    if (data.length >= octets.length && octets.every((o, i) => data[i] === o)) return { ok: true, mime };
  }
  return { ok: false, raison: "TYPE" };
}
