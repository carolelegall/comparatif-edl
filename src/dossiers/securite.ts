import { randomUUID } from "node:crypto";
import { categoriesVetusteAgence } from "@/src/bibliotheque/vetuste-agence";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/src/db";
import { postesAgence } from "@/src/bibliotheque/postes";
import { dureeOccupationAnnees } from "@/src/domain/duree";
import { ErreurRequete, lireJson, repondre, texteObligatoire } from "./api";
import { construireLignes, PIECE_FRAIS_INTERVENTION } from "./construire-lignes";
import { NonTrouve } from "./depot";
import {
  ALTERATIONS_SECURITE, CATEGORIES_SECURITE, constatsSecurite, lireSuivi, pointsSecurite, type Constat, type Suivi, type SuiviPoint,
} from "./points-securite";
import type { LigneVue, PointSecuriteVue } from "./vue";
import { lireLigneVue } from "./vue-serveur";

async function lireDossier(agenceId: string, dossierId: string) {
  const d = await prisma.dossier.findFirst({
    where: { id: dossierId, agenceId },
    select: { resultatIA: true, suiviSecurite: true, dateEntree: true, dateSortie: true, lignes: { select: { id: true, piece: true, ordrePiece: true, ordre: true } } },
  });
  if (!d) throw new NonTrouve("Dossier introuvable");
  return { d, suivi: lireSuivi(d.suiviSecurite), ids: new Set(d.lignes.map((l) => l.id)) };
}

const enregistrerSuivi = (dossierId: string, suivi: Suivi, tx: Prisma.TransactionClient = prisma) =>
  tx.dossier.update({ where: { id: dossierId }, data: { suiviSecurite: suivi as Prisma.InputJsonValue } });

function point(d: { resultatIA: unknown }, suivi: Suivi, ids: Set<string>, cle: string): PointSecuriteVue {
  const p = pointsSecurite(d.resultatIA, suivi, ids).find((x) => x.cle === cle);
  if (!p) throw new ErreurRequete(400, "Point de sécurité introuvable.");
  return p;
}

/** Ajoute un point de sécurité saisi par l'agence (catégorie, localisation, commentaire facultatif). */
export async function creerPoint(agenceId: string, dossierId: string, m: { categorie: string; piece: string; commentaire?: string }): Promise<PointSecuriteVue> {
  const { d, suivi, ids } = await lireDossier(agenceId, dossierId);
  const cle = `m-${randomUUID()}`;
  const nouveau: Suivi = { ...suivi, [cle]: { manuel: { categorie: m.categorie, piece: m.piece, creeLe: new Date().toISOString() }, commentaire: m.commentaire ?? "", alterations: [] } };
  await enregistrerSuivi(dossierId, nouveau);
  return point(d, nouveau, ids, cle);
}

/** Modifie un point : commentaire, constats cochés ; pour un point de l'agence, aussi la catégorie et la localisation. */
export async function modifierPoint(
  agenceId: string,
  dossierId: string,
  cle: string,
  m: { commentaire?: string; alterations?: string[]; categorie?: string; piece?: string },
): Promise<PointSecuriteVue> {
  const { d, suivi, ids } = await lireDossier(agenceId, dossierId);
  const actuel = point(d, suivi, ids, cle);
  const { categorie, piece, ...reste } = m;
  const s: SuiviPoint = { ...suivi[cle], ...Object.fromEntries(Object.entries(reste).filter(([, v]) => v !== undefined)) };
  if (categorie !== undefined || piece !== undefined) {
    if (!actuel.manuel || !s.manuel) throw new ErreurRequete(400, "La catégorie et la pièce d'un point repéré par l'analyse ne se modifient pas.");
    s.manuel = { ...s.manuel, ...(categorie !== undefined && { categorie }), ...(piece !== undefined && { piece }) };
  }
  const nouveau: Suivi = { ...suivi, [cle]: s };
  await enregistrerSuivi(dossierId, nouveau);
  return point(d, nouveau, ids, cle);
}

/** Supprime un point ajouté par l'agence (les points repérés par l'analyse restent affichés). */
export async function supprimerPoint(agenceId: string, dossierId: string, cle: string): Promise<void> {
  const { d, suivi, ids } = await lireDossier(agenceId, dossierId);
  if (!point(d, suivi, ids, cle).manuel) throw new ErreurRequete(400, "Un point repéré par l'analyse ne se supprime pas : ajoutez un commentaire.");
  const nouveau = { ...suivi };
  delete nouveau[cle];
  await enregistrerSuivi(dossierId, nouveau);
}

/** Catégories avec un poste direct de la bibliothèque, et l'élément affiché dans le tableau. */
const POSTE_PAR_CATEGORIE: Record<string, string> = {
  DAAF: "DETECTEUR_FUMEE",
  "Chaudière gaz": "ENTRETIEN_ANNUEL_DE_CHAUDIERE_GAZ",
  PAC: "ENTRETIEN_DE_POMPE_A_CHALEUR",
  Climatisation: "ENTRETIEN_DE_CLIMATISATION",
  Ramonage: "RAMONAGE_DE_CONDUIT_DE_FUMEE",
};
const ELEMENT_PAR_CATEGORIE: Record<string, string> = {
  DAAF: "Détecteur de fumée (DAAF)",
  "Chaudière gaz": "Chaudière gaz",
  PAC: "Pompe à chaleur",
  Climatisation: "Climatisation",
  Ramonage: "Conduit de cheminée",
};
/** Entretien annuel à la charge du locataire : pas de vétusté. */
const ENTRETIEN: Record<string, true> = { "Chaudière gaz": true, PAC: true, Climatisation: true, Ramonage: true };

/**
 * Ajoute un point au tableau des imputations : ligne chiffrée comme une dégradation (poste de la bibliothèque proposé
 * par l'IA, ou détecteur de fumée pour un point DAAF), « à vérifier », à la fin de sa pièce. Le point reste affiché.
 */
export async function ajouterPointAuTableau(agenceId: string, dossierId: string, cle: string): Promise<{ point: PointSecuriteVue; ligne: LigneVue }> {
  const { d, suivi, ids } = await lireDossier(agenceId, dossierId);
  const p = point(d, suivi, ids, cle);
  if (p.ligneId) throw new ErreurRequete(409, "Ce point est déjà dans le tableau.");

  const precisions = [p.alterations.join(", "), p.commentaire].filter(Boolean).join(" — ");
  const constat: Constat = p.manuel
    ? {
        piece: p.piece, element: (p.categorie && ELEMENT_PAR_CATEGORIE[p.categorie]) ?? p.element, type: "DEGRADATION",
        etatEntreeLibelle: "Non constaté", observationEntree: null, etatSortieLibelle: "Mauvais état", observationSortie: precisions || null,
        travaux: `${p.categorie && ENTRETIEN[p.categorie] ? "Entretien" : "Mise en sécurité"} : ${(p.categorie && ELEMENT_PAR_CATEGORIE[p.categorie]) ?? p.element}${precisions ? ` (${precisions})` : ""}`,
        domaine: p.categorie ?? "Divers",
        categorieCode: p.categorie && ENTRETIEN[p.categorie] ? "SANS" : "DEFAUT", posteCode: (p.categorie && POSTE_PAR_CATEGORIE[p.categorie]) ?? null, quantite: 1, unite: "u",
        prixEstimeEuros: null, photoRefs: [], incertain: true,
      }
    : { ...constatsSecurite(d.resultatIA)[Number(cle)], type: "DEGRADATION" };

  const [postes, categories] = await Promise.all([postesAgence(agenceId), categoriesVetusteAgence(agenceId)]);
  const { annees } = dureeOccupationAnnees(d.dateEntree, d.dateSortie);
  const { lignes } = construireLignes({ constats: [constat] }, { postes, categories, dureeAnnees: annees });
  const construite = lignes.find((l) => l.piece !== PIECE_FRAIS_INTERVENTION);
  if (!construite) throw new ErreurRequete(400, "Ce point ne peut pas être chiffré automatiquement : ajoutez une ligne à la main.");
  const { photoRefs, ...l } = construite;

  const dansPiece = d.lignes.filter((x) => x.piece === l.piece);
  const ordrePiece = dansPiece[0]?.ordrePiece ?? Math.max(-1, ...d.lignes.map((x) => x.ordrePiece)) + 1;
  const ordre = Math.max(-1, ...dansPiece.map((x) => x.ordre)) + 1;
  const photos = photoRefs.length ? await prisma.photo.findMany({ where: { dossierId, refIA: { in: photoRefs } }, select: { id: true } }) : [];

  const nouveau: Suivi = { ...suivi };
  const ligneId = await prisma.$transaction(async (tx) => {
    const creee = await tx.ligne.create({ data: { ...l, ordrePiece, ordre, aVerifier: true, dossierId } as Prisma.LigneUncheckedCreateInput });
    if (photos.length) await tx.lignePhoto.createMany({ data: photos.map((ph) => ({ ligneId: creee.id, photoId: ph.id })) });
    nouveau[cle] = { ...suivi[cle], ligneId: creee.id };
    await enregistrerSuivi(dossierId, nouveau, tx);
    return creee.id;
  });
  const ligne = await lireLigneVue(agenceId, ligneId);
  if (!ligne) throw new NonTrouve("Ligne introuvable");
  ids.add(ligneId);
  return { point: point(d, nouveau, ids, cle), ligne };
}

const cle = z.string().min(1).max(64);
const commentaire = z.string().trim().max(500, "Commentaire trop long : 500 caractères au plus.");
const categorie = z.enum(CATEGORIES_SECURITE, { error: "Catégorie inconnue." });

const requete = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("creer"), categorie, piece: texteObligatoire(100), commentaire: commentaire.optional() }),
  z.strictObject({
    action: z.literal("modifier"), cle, commentaire: commentaire.optional(), categorie: categorie.optional(), piece: texteObligatoire(100).optional(),
    alterations: z.array(z.enum(ALTERATIONS_SECURITE, { error: "Constat inconnu." })).max(ALTERATIONS_SECURITE.length).optional(),
  }),
  z.strictObject({ action: z.literal("supprimer"), cle }),
  z.strictObject({ action: z.literal("ajouterAuTableau"), cle }),
]);

/** Une seule route pour les points de sécurité d'un dossier : créer, modifier, supprimer, ajouter au tableau. */
export const securiteApi = (agenceId: string, dossierId: string, req: Request) =>
  repondre(async () => {
    const r = await lireJson(req, requete);
    switch (r.action) {
      case "creer": return { point: await creerPoint(agenceId, dossierId, r) };
      case "modifier": return { point: await modifierPoint(agenceId, dossierId, r.cle, { commentaire: r.commentaire, alterations: r.alterations, categorie: r.categorie, piece: r.piece }) };
      case "supprimer": await supprimerPoint(agenceId, dossierId, r.cle); return { ok: true };
      case "ajouterAuTableau": return await ajouterPointAuTableau(agenceId, dossierId, r.cle);
    }
  });
