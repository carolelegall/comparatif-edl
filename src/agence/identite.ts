import { z } from "zod";
import { prisma } from "@/src/db";
import { ErreurRequete } from "@/src/dossiers/api";

/** Champs de l'identité (tous facultatifs), avec leur libellé et leur longueur maximale. */
export const CHAMPS_IDENTITE = {
  nomCommercial: { max: 120 },
  raisonSociale: { max: 120 },
  formeJuridique: { max: 60 },
  capital: { max: 40 },
  adresse: { max: 300 },
  telephone: { max: 30 },
  emailContact: { max: 120 },
  rcsVille: { max: 60 },
  rcsNumero: { max: 30 },
  siren: { max: 20 },
  mentions: { max: 500 },
} as const;

export type ChampIdentite = keyof typeof CHAMPS_IDENTITE;
export type Identite = { [C in ChampIdentite]: string | null };

export const MSG_SIREN = "SIREN invalide (9 chiffres)";

const chiffres = (s: string) => s.replace(/[\s  ]/g, "");

/** SIREN : 9 chiffres dont la clé de Luhn est valide. */
export function sirenValide(valeur: string): boolean {
  const s = chiffres(valeur);
  if (!/^\d{9}$/.test(s)) return false;
  let somme = 0;
  for (let i = 0; i < 9; i++) {
    let c = Number(s[8 - i]);
    if (i % 2 === 1) {
      c *= 2;
      if (c > 9) c -= 9;
    }
    somme += c;
  }
  return somme % 10 === 0;
}

/** « 732829320 » -> « 732 829 320 ». */
export const formaterSiren = (siren: string) => chiffres(siren).replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");

export const MSG_CARACTERE = "Caractère non autorisé";
export const MENTIONS_LIGNES_MAX = 6;
const INTERDITS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/; // contrôles C0 (dont tabulation), DEL, C1, séparateurs de ligne Unicode
const INTERDITS_SAUF_SAUT = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * Texte libre : fins de ligne normalisées en \n, caractères de contrôle refusés (le texte est repris dans une feuille de
 * style d'impression), espaces retirés aux extrémités ; vide = null. Une seule ligne sauf si `multiligne`.
 */
const texte = (max: number, multiligne = false, lignesMax?: number) =>
  z
    .string({ error: "Saisie invalide." })
    .transform((s) => s.replace(/\r\n?/g, "\n"))
    .refine((s) => !(multiligne ? INTERDITS_SAUF_SAUT : INTERDITS).test(s), MSG_CARACTERE)
    .transform((s) => s.trim() || null)
    .refine((s) => s === null || s.length <= max, `${max} caractères maximum.`)
    .refine((s) => s === null || lignesMax === undefined || s.split("\n").length <= lignesMax, `${lignesMax} lignes au maximum`);

const schemaIdentite = z
  .strictObject({
    nomCommercial: texte(CHAMPS_IDENTITE.nomCommercial.max),
    raisonSociale: texte(CHAMPS_IDENTITE.raisonSociale.max),
    formeJuridique: texte(CHAMPS_IDENTITE.formeJuridique.max),
    capital: texte(CHAMPS_IDENTITE.capital.max),
    adresse: texte(CHAMPS_IDENTITE.adresse.max, true),
    telephone: texte(CHAMPS_IDENTITE.telephone.max),
    emailContact: texte(CHAMPS_IDENTITE.emailContact.max).refine(
      (s) => s === null || z.email().safeParse(s).success,
      "Adresse e-mail invalide.",
    ),
    rcsVille: texte(CHAMPS_IDENTITE.rcsVille.max),
    rcsNumero: texte(CHAMPS_IDENTITE.rcsNumero.max),
    siren: texte(CHAMPS_IDENTITE.siren.max)
      .refine((s) => s === null || sirenValide(s), MSG_SIREN)
      .transform((s) => (s === null ? null : chiffres(s))),
    mentions: texte(CHAMPS_IDENTITE.mentions.max, true, MENTIONS_LIGNES_MAX),
  })
  .partial()
  .refine((m) => Object.values(m).some((v) => v !== undefined), "Aucune modification demandée.");

/** Refus de saisie : `erreurs` donne le message de chaque champ fautif (le premier est repris dans `message`). */
export class ErreurIdentite extends ErreurRequete {
  constructor(message: string, public readonly erreurs: Partial<Record<string, string>>) {
    super(400, message);
    this.name = "ErreurIdentite";
  }
}

/** Corps JSON validé (champs inconnus refusés, y compris `agenceId`, `email`, `nom`). */
export async function lireCorpsIdentite(req: Request): Promise<Partial<Identite>> {
  let brut: unknown;
  try {
    brut = await req.json();
  } catch {
    throw new ErreurRequete(400, "Requête illisible.");
  }
  const r = schemaIdentite.safeParse(brut);
  if (r.success) return r.data;
  const erreurs: Record<string, string> = {};
  for (const i of r.error.issues) {
    if (i.code === "unrecognized_keys") throw new ErreurRequete(400, "Champ non autorisé.");
    const champ = String(i.path[0] ?? "");
    erreurs[champ] ??= i.message;
  }
  throw new ErreurIdentite(r.error.issues[0].message, erreurs);
}

const selection = {
  nom: true, logoCle: true, nomCommercial: true, raisonSociale: true, formeJuridique: true, capital: true,
  adresse: true, telephone: true, emailContact: true, rcsVille: true, rcsNumero: true, siren: true, mentions: true,
} as const;

export type IdentiteAgence = Identite & { nom: string; logoCle: string | null };

export async function lireIdentite(agenceId: string): Promise<IdentiteAgence | null> {
  return prisma.agence.findUnique({ where: { id: agenceId }, select: selection });
}

export async function modifierIdentite(agenceId: string, donnees: Partial<Identite>): Promise<IdentiteAgence> {
  return prisma.agence.update({ where: { id: agenceId }, data: donnees, select: selection });
}

/** Éléments du pied de page du document : les champs non vides, dans l'ordre, puis les mentions à part. */
export function ligneIdentite(i: Partial<Identite>): { elements: string[]; mentions: string | null } {
  const rcs = [i.rcsVille, i.rcsNumero].filter(Boolean).join(" ");
  const elements = [
    i.raisonSociale,
    i.formeJuridique,
    i.capital && `au capital de ${i.capital}`,
    i.adresse && i.adresse.split(/\s*\n\s*/).filter(Boolean).join(", "),
    i.telephone && `Tél. ${i.telephone}`,
    i.emailContact,
    rcs && `RCS ${rcs}`,
    i.siren && `SIREN ${formaterSiren(i.siren)}`,
  ].filter((e): e is string => Boolean(e));
  return { elements, mentions: i.mentions?.trim() || null };
}
