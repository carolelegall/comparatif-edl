import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/db";
import { dureeOccupationAnnees } from "@/src/domain/duree";
import { z } from "zod";
import { ErreurRequete, lireJson, repondre } from "./api";
import { construireLignes, PIECE_FRAIS_INTERVENTION } from "./construire-lignes";
import { NonTrouve } from "./depot";
import { ALTERATIONS_SECURITE, constatsSecurite, lireSuivi, pointsSecurite, type Suivi } from "./points-securite";
import type { LigneVue, PointSecuriteVue } from "./vue";
import { lireLigneVue } from "./vue-serveur";

async function lirePoint(agenceId: string, dossierId: string, index: number) {
  const d = await prisma.dossier.findFirst({
    where: { id: dossierId, agenceId },
    select: { resultatIA: true, suiviSecurite: true, dateEntree: true, dateSortie: true, lignes: { select: { id: true, piece: true, ordrePiece: true, ordre: true } } },
  });
  if (!d) throw new NonTrouve("Dossier introuvable");
  const constat = constatsSecurite(d.resultatIA)[index];
  if (!constat) throw new ErreurRequete(400, "Point de sécurité introuvable.");
  return { d, constat, suivi: lireSuivi(d.suiviSecurite) };
}

/** Enregistre le commentaire et/ou les constats cochés par l'agence sur un point. */
export async function commenterPoint(
  agenceId: string,
  dossierId: string,
  index: number,
  m: { commentaire?: string; alterations?: string[] },
): Promise<PointSecuriteVue> {
  const { d, suivi } = await lirePoint(agenceId, dossierId, index);
  const nouveau: Suivi = { ...suivi, [String(index)]: { ...suivi[String(index)], ...m } };
  await prisma.dossier.update({ where: { id: dossierId }, data: { suiviSecurite: nouveau as Prisma.InputJsonValue } });
  return pointsSecurite(d.resultatIA, nouveau, new Set(d.lignes.map((l) => l.id)))[index];
}

/**
 * Ajoute un point au tableau des imputations : ligne chiffrée comme une dégradation (poste de la bibliothèque proposé
 * par l'IA, vétusté de sa catégorie), « à vérifier », à la fin de sa pièce. Le point reste affiché, marqué « ajouté ».
 */
export async function ajouterPointAuTableau(agenceId: string, dossierId: string, index: number): Promise<{ point: PointSecuriteVue; ligne: LigneVue }> {
  const { d, constat, suivi } = await lirePoint(agenceId, dossierId, index);
  const ids = new Set(d.lignes.map((l) => l.id));
  const deja = suivi[String(index)]?.ligneId;
  if (deja && ids.has(deja)) throw new ErreurRequete(409, "Ce point est déjà dans le tableau.");

  const [postes, categories] = await Promise.all([prisma.poste.findMany(), prisma.categorieVetuste.findMany({ where: { actif: true } })]);
  const { annees } = dureeOccupationAnnees(d.dateEntree, d.dateSortie);
  const { lignes } = construireLignes({ constats: [{ ...constat, type: "DEGRADATION" }] }, { postes, categories, dureeAnnees: annees });
  const construite = lignes.find((l) => l.piece !== PIECE_FRAIS_INTERVENTION);
  if (!construite) throw new ErreurRequete(400, "Ce point ne peut pas être chiffré automatiquement : ajoutez une ligne à la main.");
  const { photoRefs, ...l } = construite;

  const dansPiece = d.lignes.filter((x) => x.piece === l.piece);
  const ordrePiece = dansPiece[0]?.ordrePiece ?? Math.max(-1, ...d.lignes.map((x) => x.ordrePiece)) + 1;
  const ordre = Math.max(-1, ...dansPiece.map((x) => x.ordre)) + 1;
  const photos = photoRefs.length
    ? await prisma.photo.findMany({ where: { dossierId, refIA: { in: photoRefs } }, select: { id: true } })
    : [];

  const ligneId = await prisma.$transaction(async (tx) => {
    const creee = await tx.ligne.create({ data: { ...l, ordrePiece, ordre, aVerifier: true, dossierId } as Prisma.LigneUncheckedCreateInput });
    if (photos.length) await tx.lignePhoto.createMany({ data: photos.map((p) => ({ ligneId: creee.id, photoId: p.id })) });
    const nouveau: Suivi = { ...suivi, [String(index)]: { ...suivi[String(index)], ligneId: creee.id } };
    await tx.dossier.update({ where: { id: dossierId }, data: { suiviSecurite: nouveau as Prisma.InputJsonValue } });
    return creee.id;
  });
  const ligne = await lireLigneVue(agenceId, ligneId);
  if (!ligne) throw new NonTrouve("Ligne introuvable");
  ids.add(ligneId);
  return { point: pointsSecurite(d.resultatIA, { ...suivi, [String(index)]: { ...suivi[String(index)], ligneId } }, ids)[index], ligne };
}

const modificationPoint = z
  .strictObject({
    index: z.number().int().min(0),
    commentaire: z.string().trim().max(500, "Commentaire trop long : 500 caractères au plus."),
    alterations: z.array(z.enum(ALTERATIONS_SECURITE, { error: "Constat inconnu." })).max(ALTERATIONS_SECURITE.length),
  })
  .partial({ commentaire: true, alterations: true });

export const commenterPointApi = (agenceId: string, dossierId: string, req: Request) =>
  repondre(async () => {
    const { index, ...m } = await lireJson(req, modificationPoint);
    return { point: await commenterPoint(agenceId, dossierId, index, m) };
  });

export const ajouterPointApi = (agenceId: string, dossierId: string, req: Request) =>
  repondre(async () => {
    const { index } = await lireJson(req, z.strictObject({ index: z.number().int().min(0) }));
    return await ajouterPointAuTableau(agenceId, dossierId, index);
  });
