import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { creerDossier } from "@/src/dossiers/depot";
import { CorpsTropGros, lireFormulaire, MAX_FICHIERS_PAR_ZONE } from "@/src/dossiers/lire-depot";
import { parserMontantCentimes } from "@/src/domain/nombres";
import { nettoyerNomFichier } from "@/src/fichiers/nom";
import { TAILLE_MAX_OCTETS, verifierFichier } from "@/src/fichiers/verifier";
import { cleFichier, stockage } from "@/src/stockage/stockage";
import { demarrerAnalyse } from "@/src/taches/demarrer";

export const dynamic = "force-dynamic";

const MSG_FORMAT = "Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum";
const EXTENSIONS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" } as const;

const DEPOT_MAX_CENTIMES = 1_000_000 * 100;
const refus = (erreur: string, status = 400) => NextResponse.json({ erreur }, { status });

type Verifie = { type: "ENTREE" | "SORTIE"; nom: string; fichier: File; mime: keyof typeof EXTENSIONS };

export const POST = avecSession(async (session, req: Request) => {
  let form: FormData;
  try {
    form = await lireFormulaire(req);
  } catch (e) {
    if (e instanceof CorpsTropGros) return refus("L'envoi est trop volumineux : 200 Mo maximum au total.", 413);
    return refus("Envoi illisible.");
  }

  const fichiers = (champ: string) => form.getAll(champ).filter((v): v is File => typeof v !== "string");
  const zones = { ENTREE: fichiers("entree"), SORTIE: fichiers("sortie") } as const;
  if (zones.ENTREE.length === 0) return refus("Ajoutez au moins un état des lieux d'entrée.");
  if (zones.SORTIE.length === 0) return refus("Ajoutez au moins un état des lieux de sortie.");
  if (zones.ENTREE.length > MAX_FICHIERS_PAR_ZONE || zones.SORTIE.length > MAX_FICHIERS_PAR_ZONE) {
    return refus(`${MAX_FICHIERS_PAR_ZONE} fichiers maximum par zone.`);
  }

  let depotCentimes: number | null = null;
  const depot = form.get("depot");
  if (typeof depot === "string" && depot.trim() !== "") {
    depotCentimes = parserMontantCentimes(depot);
    if (depotCentimes === null || depotCentimes > DEPOT_MAX_CENTIMES) {
      return refus("Dépôt de garantie non valide : saisissez un montant en euros (1 000 000 € maximum).");
    }
  }

  // Contrôle de tous les fichiers avant toute écriture, sans les charger : taille, puis type d'après les premiers octets.
  const verifies: Verifie[] = [];
  for (const type of ["ENTREE", "SORTIE"] as const) {
    for (const f of zones[type]) {
      const entete = f.size > TAILLE_MAX_OCTETS ? null : Buffer.from(await f.slice(0, 16).arrayBuffer());
      const v = entete && verifierFichier(entete);
      if (!v || !v.ok) return refus(MSG_FORMAT);
      verifies.push({ type, nom: nettoyerNomFichier(f.name), fichier: f, mime: v.mime });
    }
  }

  const cles: string[] = [];
  let dossierId: string | undefined;
  try {
    const dossier = await creerDossier(session.agenceId, { depotCentimes, analyseDemandeeLe: new Date() });
    dossierId = dossier.id;
    // Un fichier à la fois : une seule copie en mémoire à tout instant.
    for (const f of verifies) {
      const cle = cleFichier(session.agenceId, dossier.id, randomUUID(), EXTENSIONS[f.mime]);
      cles.push(cle);
      const data = Buffer.from(await f.fichier.arrayBuffer());
      await stockage().ecrire(cle, data, f.mime);
      await prisma.document.create({
        data: { dossierId: dossier.id, type: f.type, nomFichier: f.nom, cle, mime: f.mime, taille: data.length },
      });
    }
    await demarrerAnalyse(dossier.id);
    return NextResponse.json({ id: dossier.id }, { status: 201 });
  } catch (e) {
    console.error("Création de dossier impossible", e);
    // Nettoyage au mieux : le dossier (documents en cascade) puis les fichiers déjà stockés.
    if (dossierId) await prisma.dossier.deleteMany({ where: { id: dossierId } }).catch(() => {});
    for (const cle of cles) await stockage().supprimer(cle).catch(() => {});
    return refus("Le dossier n'a pas pu être créé. Réessayez.", 500);
  }
});
