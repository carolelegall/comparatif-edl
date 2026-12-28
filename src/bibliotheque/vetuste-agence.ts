import { Prisma, type CategorieVetuste } from "@prisma/client";
import { prisma } from "@/src/db";
import { ErreurRequete } from "@/src/dossiers/api";
import { NonTrouve } from "@/src/dossiers/depot";

/**
 * Grille de vétusté propre à chaque agence, sur le modèle des prix d'agence : sans ligne VetusteAgence, l'agence suit
 * la grille commune ; avec, elle utilise ses propres valeurs. Une modification de la grille commune par une administratrice
 * n'est pas imposée : chaque agence garde ses valeurs actuelles et voit les nouvelles comme une proposition.
 */
export type Valeurs = { dureeVieAns: number | null; franchiseAns: number | null; tauxAnnuel: number | null; partResiduelle: number | null };
const CHAMPS = ["dureeVieAns", "franchiseAns", "tauxAnnuel", "partResiduelle"] as const;

const valeurs = (v: Valeurs): Valeurs => ({ dureeVieAns: v.dureeVieAns, franchiseAns: v.franchiseAns, tauxAnnuel: v.tauxAnnuel, partResiduelle: v.partResiduelle });
const memes = (a: Valeurs, b: Valeurs) => CHAMPS.every((c) => a[c] === b[c]);

/** Catégories (actives par défaut) avec les valeurs de l'agence quand elle en a : à utiliser pour tout calcul de vétusté. */
export async function categoriesVetusteAgence(agenceId: string, where: Prisma.CategorieVetusteWhereInput = { actif: true }): Promise<CategorieVetuste[]> {
  const [cats, propres] = await Promise.all([
    prisma.categorieVetuste.findMany({ where }),
    prisma.vetusteAgence.findMany({ where: { agenceId } }),
  ]);
  const parCat = new Map(propres.map((p) => [p.categorieId, p]));
  return cats.map((c) => {
    const p = parCat.get(c.id);
    return p ? { ...c, ...valeurs(p) } : c;
  });
}

/** Une catégorie avec les valeurs de l'agence (recalcul d'une ligne). */
export async function categorieVetusteAgence(agenceId: string, c: CategorieVetuste): Promise<CategorieVetuste> {
  const p = await prisma.vetusteAgence.findUnique({ where: { agenceId_categorieId: { agenceId, categorieId: c.id } } });
  return p ? { ...c, ...valeurs(p) } : c;
}

export type CategorieAgenceVue = {
  id: string; code: string; libelle: string; type: "LINEAIRE" | "SANS_VETUSTE"; modifie: boolean;
  /** Valeurs utilisées par l'agence. */
  dureeVieAns: number | null; franchiseAns: number | null; tauxAnnuel: number | null; partResiduelle: number | null;
  /** Valeurs communes, pour comparaison et pour « Rétablir ». */
  commune: Valeurs;
  personnalisee: boolean;
  proposition: Valeurs | null;
};

export async function lireGrilleAgence(agenceId: string): Promise<CategorieAgenceVue[]> {
  const [cats, propres] = await Promise.all([
    prisma.categorieVetuste.findMany({ where: { actif: true }, orderBy: { libelle: "asc" } }),
    prisma.vetusteAgence.findMany({ where: { agenceId } }),
  ]);
  const parCat = new Map(propres.map((p) => [p.categorieId, p]));
  return cats.map((c) => {
    const p = parCat.get(c.id);
    const commune = valeurs(c);
    const actuelles = p ? valeurs(p) : commune;
    return {
      id: c.id, code: c.code, libelle: c.libelle, type: c.type, modifie: c.modifie, ...actuelles, commune,
      personnalisee: !!p && !memes(actuelles, commune),
      proposition: p?.propositionLe ? (p.propositionValeurs as Valeurs) : null,
    };
  });
}

/** L'agence remplace une ou plusieurs valeurs d'une catégorie par les siennes. */
export async function modifierVetusteAgence(agenceId: string, categorieId: string, m: Partial<Valeurs>): Promise<void> {
  const c = await prisma.categorieVetuste.findFirst({ where: { id: categorieId, actif: true } });
  if (!c) throw new NonTrouve("Catégorie introuvable");
  if (c.type === "SANS_VETUSTE") throw new ErreurRequete(400, "Cette catégorie n'a pas de vétusté.");
  const actuel = await prisma.vetusteAgence.findUnique({ where: { agenceId_categorieId: { agenceId, categorieId } } });
  const nouvelles = { ...valeurs(actuel ?? c), ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) } as Valeurs;
  await prisma.vetusteAgence.upsert({
    where: { agenceId_categorieId: { agenceId, categorieId } },
    update: nouvelles,
    create: { agenceId, categorieId, ...nouvelles },
  });
}

/** Retour à la grille commune pour cette catégorie. */
export async function retablirVetusteAgence(agenceId: string, categorieId: string): Promise<void> {
  await prisma.vetusteAgence.deleteMany({ where: { agenceId, categorieId } });
}

/** L'agence accepte les nouvelles valeurs communes (une catégorie, ou toutes) : elle suit de nouveau la grille commune. */
export async function accepterPropositionVetuste(agenceId: string, categorieId: string | null): Promise<void> {
  await prisma.vetusteAgence.deleteMany({ where: { agenceId, propositionLe: { not: null }, ...(categorieId && { categorieId }) } });
}

/** L'agence garde ses valeurs : la proposition disparaît. */
export async function refuserPropositionVetuste(agenceId: string, categorieId: string | null): Promise<void> {
  await prisma.vetusteAgence.updateMany({
    where: { agenceId, propositionLe: { not: null }, ...(categorieId && { categorieId }) },
    data: { propositionValeurs: Prisma.DbNull, propositionLe: null },
  });
}

/**
 * Après une modification de la grille commune par une administratrice : les autres agences gardent leurs valeurs
 * (copiées si elles suivaient la grille commune) et voient les nouvelles comme une proposition. L'administratrice les adopte.
 */
export async function proposerNouvellesValeurs(tx: Prisma.TransactionClient, adminAgenceId: string, avant: CategorieVetuste, apres: Valeurs): Promise<void> {
  if (memes(valeurs(avant), apres)) return;
  const proposition = { propositionValeurs: apres as Prisma.InputJsonValue, propositionLe: new Date() };
  const avecValeurs = new Set((await tx.vetusteAgence.findMany({ where: { categorieId: avant.id }, select: { agenceId: true } })).map((x) => x.agenceId));
  const agences = await tx.agence.findMany({ where: { id: { not: adminAgenceId } }, select: { id: true } });
  const aFiger = agences.filter((a) => !avecValeurs.has(a.id));
  if (aFiger.length) {
    await tx.vetusteAgence.createMany({
      data: aFiger.map((a) => ({ agenceId: a.id, categorieId: avant.id, ...valeurs(avant), ...proposition })),
      skipDuplicates: true,
    });
  }
  await tx.vetusteAgence.updateMany({ where: { categorieId: avant.id, agenceId: { in: [...avecValeurs].filter((id) => id !== adminAgenceId) } }, data: proposition });
  await tx.vetusteAgence.deleteMany({ where: { categorieId: avant.id, agenceId: adminAgenceId } });
}
