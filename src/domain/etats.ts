export type Etat = "NF" | "BE" | "EU" | "ME" | "NC";

const TABLE: Record<string, Etat> = {
  neuf: "NF", nf: "NF",
  "bon etat": "BE", be: "BE", "tres bon": "BE", "tres bon etat": "BE", tb: "BE", correct: "BE",
  "etat d usage": "EU", use: "EU", usage: "EU", "usage normal": "EU", eu: "EU", "etat moyen": "EU", moyen: "EU",
  "mauvais etat": "ME", me: "ME", degrade: "ME", hs: "ME", "hors service": "ME", abime: "ME",
  "non constate": "NC", nc: "NC",
};

/** Normalise un libellé d'état (insensible à la casse et aux accents). Inconnu ou vide → NC. */
export function normaliserEtat(libelle: string): Etat {
  const cle = libelle
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return TABLE[cle] ?? "NC";
}
