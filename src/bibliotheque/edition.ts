import { randomUUID } from "node:crypto";
import { prisma } from "@/src/db";
import { ErreurRequete } from "@/src/dossiers/api";
import { NonTrouve } from "@/src/dossiers/depot";
import { POSTES_PROTEGES } from "./postes-proteges";
import { proposerNouvellesValeurs } from "./vetuste-agence";

/** Un poste tel que l'écran « Bibliothèque » l'affiche, pour une agence. */
export type PosteVue = {
  id: string;
  code: string;
  libelle: string;
  domaine: string;
  unite: string;
  categorieCode: string;
  /** Prix et « sur devis » de la bibliothèque commune (pour un poste propre à l'agence : les siens). */
  prixCommun: number;
  surDevisCommun: boolean;
  /** Prix et « sur devis » fixés par l'agence (null : comme la bibliothèque commune). */
  prixAgence: number | null;
  surDevisAgence: boolean | null;
  /** TVA (0, 10 ou 20 %) : commune, et celle de l'agence (null : comme la commune). Le prix est toujours TTC. */
  tvaCommun: number;
  tvaAgence: number | null;
  /** Poste créé par l'agence elle-même. */
  propre: boolean;
  /** Poste commun utilisé directement par l'analyse : modifiable, pas supprimable. */
  protege: boolean;
  /** Nouveau prix commun proposé, en attente de l'accord de l'agence (null : aucune proposition). */
  proposition: { prix: number; surDevis: boolean } | null;
};

export type CategorieVue = {
  id: string; code: string; libelle: string; type: "LINEAIRE" | "SANS_VETUSTE";
  dureeVieAns: number | null; franchiseAns: number | null; tauxAnnuel: number | null; partResiduelle: number | null; modifie: boolean;
};

export async function lireBibliotheque(agenceId: string): Promise<{ postes: PosteVue[]; categories: CategorieVue[] }> {
  const [postes, prix, categories] = await Promise.all([
    prisma.poste.findMany({ where: { actif: true, OR: [{ agenceId: null }, { agenceId }] }, include: { categorie: { select: { code: true } } }, orderBy: [{ domaine: "asc" }, { libelle: "asc" }] }),
    prisma.prixAgence.findMany({ where: { agenceId } }),
    lireCategories(),
  ]);
  const parPoste = new Map(prix.map((p) => [p.posteId, p]));
  return {
    postes: postes.map((p) => ({
      id: p.id, code: p.code, libelle: p.libelle, domaine: p.domaine, unite: p.unite, categorieCode: p.categorie.code,
      prixCommun: p.prixCentimes, surDevisCommun: p.surDevisParDefaut,
      prixAgence: parPoste.get(p.id)?.prixCentimes ?? null, surDevisAgence: parPoste.get(p.id)?.surDevis ?? null,
      tvaCommun: p.tauxTva, tvaAgence: parPoste.get(p.id)?.tauxTva ?? null,
      propre: p.agenceId === agenceId,
      protege: POSTES_PROTEGES.has(p.code),
      proposition: (() => {
        const a = parPoste.get(p.id);
        return a?.propositionLe ? { prix: a.propositionPrix ?? p.prixCentimes, surDevis: a.propositionSurDevis ?? p.surDevisParDefaut } : null;
      })(),
    })),
    categories,
  };
}

export async function lireCategories(): Promise<CategorieVue[]> {
  const cats = await prisma.categorieVetuste.findMany({ where: { actif: true }, orderBy: { libelle: "asc" } });
  return cats.map((c) => ({
    id: c.id, code: c.code, libelle: c.libelle, type: c.type, dureeVieAns: c.dureeVieAns, franchiseAns: c.franchiseAns,
    tauxAnnuel: c.tauxAnnuel, partResiduelle: c.partResiduelle, modifie: c.modifie,
  }));
}

async function categorieActive(code: string) {
  const c = await prisma.categorieVetuste.findFirst({ where: { code, actif: true } });
  if (!c) throw new ErreurRequete(400, "Catégorie de vétusté inconnue.");
  return c;
}

/** Prix d'agence pour un poste commun ; pour un poste propre à l'agence, modifie directement le poste. null : retour au prix commun. */
export async function fixerPrixAgence(agenceId: string, posteId: string, m: { prixCentimes?: number | null; surDevis?: boolean | null }): Promise<void> {
  const p = await prisma.poste.findFirst({ where: { id: posteId, OR: [{ agenceId: null }, { agenceId }] } });
  if (!p) throw new NonTrouve("Poste introuvable");
  if (p.agenceId === agenceId) {
    await prisma.poste.update({
      where: { id: p.id },
      data: { ...(m.prixCentimes != null && { prixCentimes: m.prixCentimes }), ...(m.surDevis != null && { surDevisParDefaut: m.surDevis }) },
    });
    return;
  }
  const actuel = await prisma.prixAgence.findUnique({ where: { agenceId_posteId: { agenceId, posteId } } });
  const prixCentimes = m.prixCentimes !== undefined ? m.prixCentimes : actuel?.prixCentimes ?? null;
  const surDevis = m.surDevis !== undefined ? m.surDevis : actuel?.surDevis ?? null;
  if (prixCentimes === null && surDevis === null && (actuel?.tauxTva ?? null) === null && !actuel?.propositionLe) {
    await prisma.prixAgence.deleteMany({ where: { agenceId, posteId } });
    return;
  }
  await prisma.prixAgence.upsert({
    where: { agenceId_posteId: { agenceId, posteId } },
    update: { prixCentimes, surDevis },
    create: { agenceId, posteId, prixCentimes, surDevis },
  });
}

export const TAUX_TVA = [0, 10, 20] as const;

/**
 * TVA d'un poste. Administratrice (`commune`) : celle de la bibliothèque commune. Agence : la sienne pour un poste
 * commun (retour à la TVA commune si c'est la même), ou directement celle de son propre poste. Le prix TTC ne change pas.
 */
export async function fixerTvaPoste(agenceId: string, posteId: string, tva: number, commune: boolean): Promise<void> {
  if (!(TAUX_TVA as readonly number[]).includes(tva)) throw new ErreurRequete(400, "TVA invalide : 0, 10 ou 20 %.");
  if (commune) {
    await exigerAdministrateur(agenceId);
    const { count } = await prisma.poste.updateMany({ where: { id: posteId, agenceId: null }, data: { tauxTva: tva, modifie: true } });
    if (count === 0) throw new NonTrouve("Poste introuvable");
    return;
  }
  const p = await prisma.poste.findFirst({ where: { id: posteId, OR: [{ agenceId: null }, { agenceId }] } });
  if (!p) throw new NonTrouve("Poste introuvable");
  if (p.agenceId === agenceId) {
    await prisma.poste.update({ where: { id: p.id }, data: { tauxTva: tva } });
    return;
  }
  const tauxTva = tva === p.tauxTva ? null : tva;
  const actuel = await prisma.prixAgence.findUnique({ where: { agenceId_posteId: { agenceId, posteId } } });
  if (!actuel) {
    if (tauxTva !== null) await prisma.prixAgence.create({ data: { agenceId, posteId, tauxTva } });
    return;
  }
  if (tauxTva === null && actuel.prixCentimes === null && actuel.surDevis === null && !actuel.propositionLe) {
    await prisma.prixAgence.delete({ where: { id: actuel.id } });
    return;
  }
  await prisma.prixAgence.update({ where: { id: actuel.id }, data: { tauxTva } });
}

type NouveauPoste = { libelle: string; domaine: string; unite: string; prixCentimes: number; surDevis: boolean; categorieCode: string };

/** Code unique lisible : « AG_PORTE_DE_GARAGE_1a2b3c » (agence) ou « PORTE_DE_GARAGE » (commun). */
function codeDepuis(libelle: string, suffixe: boolean): string {
  const base = libelle.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "POSTE";
  return suffixe ? `AG_${base}_${randomUUID().slice(0, 6)}` : base;
}

export async function creerPosteAgence(agenceId: string, m: NouveauPoste): Promise<string> {
  const cat = await categorieActive(m.categorieCode);
  const p = await prisma.poste.create({
    data: {
      code: codeDepuis(m.libelle, true), libelle: m.libelle, domaine: m.domaine, unite: m.unite, prixCentimes: m.prixCentimes,
      surDevisParDefaut: m.surDevis, aValider: false, categorieId: cat.id, agenceId,
    },
  });
  return p.id;
}

/** Modifie un poste propre à l'agence (libellé, domaine, unité, catégorie). */
export async function modifierPosteAgence(agenceId: string, posteId: string, m: Partial<NouveauPoste>): Promise<void> {
  const p = await prisma.poste.findFirst({ where: { id: posteId, agenceId } });
  if (!p) throw new NonTrouve("Poste introuvable");
  await prisma.poste.update({ where: { id: p.id }, data: await champsPoste(m) });
}

export async function supprimerPosteAgence(agenceId: string, posteId: string): Promise<void> {
  const { count } = await prisma.poste.deleteMany({ where: { id: posteId, agenceId } });
  if (count === 0) throw new NonTrouve("Poste introuvable");
}

async function champsPoste(m: Partial<NouveauPoste>) {
  return {
    ...(m.libelle !== undefined && { libelle: m.libelle }),
    ...(m.domaine !== undefined && { domaine: m.domaine }),
    ...(m.unite !== undefined && { unite: m.unite }),
    ...(m.prixCentimes !== undefined && { prixCentimes: m.prixCentimes }),
    ...(m.surDevis !== undefined && { surDevisParDefaut: m.surDevis }),
    ...(m.categorieCode !== undefined && { categorieId: (await categorieActive(m.categorieCode)).id }),
  };
}

// ---------- Administratrices : bibliothèque commune et grille de vétusté ----------

export async function exigerAdministrateur(agenceId: string): Promise<void> {
  const a = await prisma.agence.findUnique({ where: { id: agenceId }, select: { administrateur: true } });
  if (!a?.administrateur) throw new ErreurRequete(403, "Réservé aux administratrices de chiffrEDL.");
}

/**
 * Modifie un poste de la bibliothèque commune ; il n'est plus jamais remplacé par la mise à jour du serveur.
 * Un changement de prix ou de « sur devis » n'est pas imposé aux agences : chacune garde son tarif actuel et voit le
 * nouveau prix comme une proposition, qu'elle accepte ou non (l'agence de l'administratrice qui modifie l'adopte d'office).
 */
export async function modifierPosteCommun(agenceId: string, posteId: string, m: Partial<NouveauPoste>): Promise<void> {
  await exigerAdministrateur(agenceId);
  const p = await prisma.poste.findFirst({ where: { id: posteId, agenceId: null } });
  if (!p) throw new NonTrouve("Poste introuvable");
  const data = await champsPoste(m);
  const nouveauPrix = data.prixCentimes ?? p.prixCentimes;
  const nouveauDevis = data.surDevisParDefaut ?? p.surDevisParDefaut;
  const tarifChange = nouveauPrix !== p.prixCentimes || nouveauDevis !== p.surDevisParDefaut;
  await prisma.$transaction(async (tx) => {
    await tx.poste.update({ where: { id: p.id }, data: { ...data, modifie: true, aValider: false } });
    if (!tarifChange) return;
    const proposition = { propositionPrix: nouveauPrix, propositionSurDevis: nouveauDevis, propositionLe: new Date() };
    // Agences qui suivaient le prix commun : elles gardent l'ancien, le nouveau leur est proposé.
    const avecPrix = new Set((await tx.prixAgence.findMany({ where: { posteId: p.id }, select: { agenceId: true } })).map((x) => x.agenceId));
    const agences = await tx.agence.findMany({ where: { id: { not: agenceId } }, select: { id: true } });
    const aFiger = agences.filter((a) => !avecPrix.has(a.id));
    if (aFiger.length) {
      await tx.prixAgence.createMany({
        data: aFiger.map((a) => ({ agenceId: a.id, posteId: p.id, prixCentimes: p.prixCentimes, surDevis: p.surDevisParDefaut, ...proposition })),
        skipDuplicates: true,
      });
    }
    // Agences qui avaient déjà leur propre prix : elles le gardent, et voient aussi la proposition.
    await tx.prixAgence.updateMany({ where: { posteId: p.id, agenceId: { in: [...avecPrix].filter((id) => id !== agenceId) } }, data: proposition });
    // L'administratrice qui modifie adopte le nouveau prix commun.
    await tx.prixAgence.deleteMany({ where: { posteId: p.id, agenceId, prixCentimes: p.prixCentimes, surDevis: p.surDevisParDefaut } });
  });
}

/** L'agence accepte le prix commun proposé (un poste, ou tous) : elle suit désormais la bibliothèque commune pour ce poste. */
export async function accepterProposition(agenceId: string, posteId: string | null): Promise<void> {
  await prisma.prixAgence.deleteMany({ where: { agenceId, propositionLe: { not: null }, ...(posteId && { posteId }) } });
}

/** L'agence garde son prix (un poste, ou tous) : la proposition disparaît. */
export async function refuserProposition(agenceId: string, posteId: string | null): Promise<void> {
  await prisma.prixAgence.updateMany({
    where: { agenceId, propositionLe: { not: null }, ...(posteId && { posteId }) },
    data: { propositionPrix: null, propositionSurDevis: null, propositionLe: null },
  });
}

export async function creerPosteCommun(agenceId: string, m: NouveauPoste): Promise<string> {
  await exigerAdministrateur(agenceId);
  const cat = await categorieActive(m.categorieCode);
  let code = codeDepuis(m.libelle, false);
  if (await prisma.poste.findUnique({ where: { code } })) code = `${code}_${randomUUID().slice(0, 4).toUpperCase()}`;
  const p = await prisma.poste.create({
    data: {
      code, libelle: m.libelle, domaine: m.domaine, unite: m.unite, prixCentimes: m.prixCentimes, surDevisParDefaut: m.surDevis,
      aValider: false, modifie: true, categorieId: cat.id,
    },
  });
  return p.id;
}

/** Modifie une catégorie de la grille de vétusté ; elle n'est plus remplacée par la mise à jour du serveur. */
export async function modifierCategorie(
  agenceId: string,
  id: string,
  m: { libelle?: string; dureeVieAns?: number; franchiseAns?: number; tauxAnnuel?: number; partResiduelle?: number },
): Promise<void> {
  await exigerAdministrateur(agenceId);
  const c = await prisma.categorieVetuste.findFirst({ where: { id, actif: true } });
  if (!c) throw new NonTrouve("Catégorie introuvable");
  if (c.type === "SANS_VETUSTE" && (m.dureeVieAns !== undefined || m.franchiseAns !== undefined || m.tauxAnnuel !== undefined || m.partResiduelle !== undefined)) {
    throw new ErreurRequete(400, "Cette catégorie n'a pas de vétusté.");
  }
  await prisma.$transaction(async (tx) => {
    const apres = await tx.categorieVetuste.update({ where: { id }, data: { ...m, modifie: true } });
    await proposerNouvellesValeurs(tx, agenceId, c, apres);
  });
}

/**
 * Retire un poste de la bibliothèque commune (administratrices) : il n'est plus proposé à l'analyse ni affiché ; il reste en
 * base pour les dossiers qui l'utilisent et pour que la mise à jour du serveur ne le recrée pas.
 */
export async function supprimerPosteCommun(agenceId: string, posteId: string): Promise<void> {
  await exigerAdministrateur(agenceId);
  const p = await prisma.poste.findFirst({ where: { id: posteId, agenceId: null, actif: true } });
  if (!p) throw new NonTrouve("Poste introuvable");
  if (POSTES_PROTEGES.has(p.code)) throw new ErreurRequete(400, "Ce poste est utilisé directement par l'analyse : il peut être modifié, mais pas supprimé.");
  await prisma.$transaction([
    prisma.poste.update({ where: { id: p.id }, data: { actif: false, modifie: true } }),
    prisma.prixAgence.deleteMany({ where: { posteId: p.id } }),
  ]);
}
