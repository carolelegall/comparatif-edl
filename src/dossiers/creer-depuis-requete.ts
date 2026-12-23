import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/src/db";
import { creerDossier } from "@/src/dossiers/depot";
import { parserMontantCentimes } from "@/src/domain/nombres";
import { nettoyerNomFichier } from "@/src/fichiers/nom";
import { cleFichier, stockage } from "@/src/stockage/stockage";
import { demarrerAnalyse } from "@/src/taches/demarrer";
import { analysePermise, MSG_ESSAI_TERMINE } from "@/src/agence/essai";
import { ErreurDepot, MSG_CORPS_TROP_GROS, recevoirDepot, TAILLE_MAX_CORPS_OCTETS } from "./recevoir-depot";

const EXTENSIONS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" } as const;
const DEPOT_MAX_CENTIMES = 1_000_000 * 100;

const refus = (erreur: string, status: number) => NextResponse.json({ erreur }, { status });

/**
 * Crée un dossier à partir d'un envoi multipart (champs `entree`, `sortie`, `depot`), en flux.
 * Tout ou rien : au moindre refus ou incident, le dossier et les fichiers déjà écrits sont supprimés.
 */
export async function creerDossierDepuisRequete(agenceId: string, req: Request): Promise<Response> {
  const annonce = Number(req.headers.get("content-length"));
  if (Number.isFinite(annonce) && annonce > TAILLE_MAX_CORPS_OCTETS) return refus(MSG_CORPS_TROP_GROS, 413);
  const type = req.headers.get("content-type") ?? "";
  if (!req.body || !/^multipart\/form-data/i.test(type)) return refus("Envoi illisible.", 400);

  if (!(await analysePermise(agenceId))) return refus(MSG_ESSAI_TERMINE, 402);

  const cles: string[] = [];
  let dossierId: string | undefined;
  try {
    const dossier = await creerDossier(agenceId, { analyseDemandeeLe: new Date() });
    dossierId = dossier.id;
    const id = dossier.id;

    const { depot, nb } = await recevoirDepot(req.body, type, {
      nouvelleCle: (mime) => {
        const cle = cleFichier(agenceId, id, randomUUID(), EXTENSIONS[mime]);
        cles.push(cle); // enregistrée avant l'écriture : nettoyée même si l'écriture échoue en route
        return cle;
      },
      ecrireFlux: (cle, flux, mime) => stockage().ecrireFlux(cle, flux, mime),
      fichierRecu: async (f) => {
        await prisma.document.create({
          data: { dossierId: id, type: f.type, nomFichier: nettoyerNomFichier(f.nom), cle: f.cle, mime: f.mime, taille: f.taille },
        });
      },
    });

    if (nb.ENTREE === 0) throw new ErreurDepot(400, "Ajoutez au moins un état des lieux d'entrée.");
    if (nb.SORTIE === 0) throw new ErreurDepot(400, "Ajoutez au moins un état des lieux de sortie.");
    let depotCentimes: number | null = null;
    if (depot !== null && depot.trim() !== "") {
      depotCentimes = parserMontantCentimes(depot);
      if (depotCentimes === null || depotCentimes > DEPOT_MAX_CENTIMES) {
        throw new ErreurDepot(400, "Dépôt de garantie non valide : saisissez un montant en euros (1 000 000 € maximum).");
      }
      await prisma.dossier.update({ where: { id }, data: { depotCentimes } });
    }
    await demarrerAnalyse(id);
    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    if (!(e instanceof ErreurDepot)) console.error("Création de dossier impossible", e);
    // Nettoyage au mieux : le dossier (documents en cascade) puis les fichiers déjà stockés.
    if (dossierId) await prisma.dossier.deleteMany({ where: { id: dossierId } }).catch(() => {});
    for (const cle of cles) await stockage().supprimer(cle).catch(() => {});
    if (e instanceof ErreurDepot) return refus(e.message, e.status);
    return refus("Le dossier n'a pas pu être créé. Réessayez.", 500);
  }
}
