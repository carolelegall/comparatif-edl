import { randomUUID } from "node:crypto";
import { prisma } from "@/src/db";
import { versJpeg } from "@/src/fichiers/images-pdf";
import { clesPhoto, cleMiniature, fabriquerMiniature } from "@/src/fichiers/miniature";
import { cleFichier, stockage } from "@/src/stockage/stockage";
import { ErreurRequete } from "./api";
import { NonTrouve } from "./depot";
import type { LigneVue } from "./vue";
import { lireLigneVue } from "./vue-serveur";

export const MSG_PHOTO_ILLISIBLE = "Cette image n'a pas pu être lue. Essayez une autre photo JPEG ou PNG.";

/** Suppression de fichiers en meilleur effort : un fichier orphelin ne doit jamais faire échouer l'opération. */
export async function supprimerFichiers(cles: string[]): Promise<void> {
  for (const cle of cles) {
    try {
      await stockage().supprimer(cle);
    } catch (e) {
      console.error("Suppression du fichier impossible", cle, e);
    }
  }
}

async function ligneDeLAgence(agenceId: string, ligneId: string) {
  const l = await prisma.ligne.findFirst({
    where: { id: ligneId, dossier: { agenceId } },
    select: { id: true, dossierId: true, devisDocumentId: true },
  });
  if (!l) throw new NonTrouve("Ligne introuvable");
  return l;
}

async function vue(agenceId: string, ligneId: string): Promise<LigneVue> {
  const v = await lireLigneVue(agenceId, ligneId);
  if (!v) throw new NonTrouve("Ligne introuvable");
  return v;
}

/** Supprime (ligne + fichier) les photos importées parmi `photoIds` qui ne sont plus liées à aucune ligne. */
export async function nettoyerPhotosImportees(dossierId: string, photoIds: string[]): Promise<void> {
  if (photoIds.length === 0) return;
  const orphelines = await prisma.photo.findMany({
    where: { id: { in: photoIds }, dossierId, source: "IMPORTEE", lignes: { none: {} } },
    select: { id: true, cle: true },
  });
  if (orphelines.length === 0) return;
  await prisma.photo.deleteMany({ where: { id: { in: orphelines.map((p) => p.id) } } });
  await supprimerFichiers(orphelines.flatMap((p) => clesPhoto(p.cle)));
}

/** Importe une photo (JPEG ou PNG déjà contrôlé) : ré-encodée en JPEG, stockée, ajoutée aux photos de la ligne. */
export async function importerPhoto(agenceId: string, ligneId: string, data: Buffer): Promise<LigneVue> {
  const l = await ligneDeLAgence(agenceId, ligneId);
  let jpeg: Buffer;
  try {
    jpeg = await versJpeg(data);
  } catch {
    throw new ErreurRequete(400, MSG_PHOTO_ILLISIBLE);
  }
  const cle = cleFichier(agenceId, l.dossierId, randomUUID(), "jpg");
  await stockage().ecrire(cle, jpeg, "image/jpeg");
  try {
    await stockage().ecrire(cleMiniature(cle), await fabriquerMiniature(jpeg), "image/jpeg");
  } catch (e) {
    console.error("Miniature non créée (elle sera fabriquée à la demande)", e);
  }
  try {
    await prisma.photo.create({
      data: { dossierId: l.dossierId, cle, source: "IMPORTEE", lignes: { create: { ligneId: l.id } } },
    });
  } catch (e) {
    await supprimerFichiers(clesPhoto(cle));
    throw e;
  }
  return vue(agenceId, ligneId);
}

/** Remplace les photos de la ligne par une sélection de photos du même dossier. */
export async function choisirPhotos(agenceId: string, ligneId: string, photoIds: string[]): Promise<LigneVue> {
  const l = await ligneDeLAgence(agenceId, ligneId);
  const ids = [...new Set(photoIds)];
  const valides = await prisma.photo.count({ where: { id: { in: ids }, dossierId: l.dossierId } });
  if (valides !== ids.length) throw new NonTrouve("Photo introuvable");
  const avant = await prisma.lignePhoto.findMany({ where: { ligneId }, select: { photoId: true } });
  await prisma.$transaction([
    prisma.lignePhoto.deleteMany({ where: { ligneId } }),
    prisma.lignePhoto.createMany({ data: ids.map((photoId) => ({ ligneId, photoId })) }),
  ]);
  await nettoyerPhotosImportees(l.dossierId, avant.map((p) => p.photoId).filter((id) => !ids.includes(id)));
  return vue(agenceId, ligneId);
}

/** Retire une photo de la ligne ; une photo importée qui n'est plus utilisée est supprimée avec son fichier. */
export async function retirerPhoto(agenceId: string, ligneId: string, photoId: string): Promise<LigneVue> {
  const l = await ligneDeLAgence(agenceId, ligneId);
  const { count } = await prisma.lignePhoto.deleteMany({ where: { ligneId, photoId } });
  if (count === 0) throw new NonTrouve("Photo introuvable");
  await nettoyerPhotosImportees(l.dossierId, [photoId]);
  return vue(agenceId, ligneId);
}

/** Joint un devis (PDF déjà contrôlé) à la ligne ; un devis précédent est supprimé avec son fichier. */
export async function joindreDevis(agenceId: string, ligneId: string, f: { data: Buffer; nom: string }): Promise<LigneVue> {
  const l = await ligneDeLAgence(agenceId, ligneId);
  const cle = cleFichier(agenceId, l.dossierId, randomUUID(), "pdf");
  await stockage().ecrire(cle, f.data, "application/pdf");
  let ancienneCle: string | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: { dossierId: l.dossierId, type: "DEVIS", nomFichier: f.nom.slice(0, 200), cle, mime: "application/pdf", taille: f.data.length },
      });
      await tx.ligne.update({ where: { id: l.id }, data: { devisDocumentId: doc.id } });
      if (l.devisDocumentId) {
        const ancien = await tx.document.findFirst({ where: { id: l.devisDocumentId, dossierId: l.dossierId, type: "DEVIS" } });
        if (ancien) {
          await tx.document.delete({ where: { id: ancien.id } });
          ancienneCle = ancien.cle;
        }
      }
    });
  } catch (e) {
    await supprimerFichiers([cle]);
    throw e;
  }
  if (ancienneCle) await supprimerFichiers([ancienneCle]);
  return vue(agenceId, ligneId);
}

/** Supprime la ligne, son devis et les photos importées qu'elle était seule à utiliser (fichiers compris). */
export async function supprimerLigneComplete(agenceId: string, ligneId: string): Promise<void> {
  const l = await ligneDeLAgence(agenceId, ligneId);
  const photos = await prisma.lignePhoto.findMany({ where: { ligneId }, select: { photoId: true } });
  const devis = l.devisDocumentId
    ? await prisma.document.findFirst({ where: { id: l.devisDocumentId, dossierId: l.dossierId, type: "DEVIS" } })
    : null;
  await prisma.$transaction(async (tx) => {
    await tx.ligne.delete({ where: { id: ligneId } });
    if (devis) await tx.document.delete({ where: { id: devis.id } });
  });
  if (devis) await supprimerFichiers([devis.cle]);
  await nettoyerPhotosImportees(l.dossierId, photos.map((p) => p.photoId));
}

/** Supprime le dossier (cascade en base) puis, en meilleur effort, tous ses fichiers stockés. */
export async function supprimerDossierComplet(agenceId: string, id: string): Promise<void> {
  const d = await prisma.dossier.findFirst({
    where: { id, agenceId },
    select: { documents: { select: { cle: true } }, photos: { select: { cle: true } } },
  });
  if (!d) throw new NonTrouve("Dossier introuvable");
  const { count } = await prisma.dossier.deleteMany({ where: { id, agenceId } });
  if (count === 0) throw new NonTrouve("Dossier introuvable");
  await supprimerFichiers([...d.documents.map((x) => x.cle), ...d.photos.flatMap((x) => clesPhoto(x.cle))]);
}
