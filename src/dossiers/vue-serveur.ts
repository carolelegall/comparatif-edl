import { createHash } from "node:crypto";
import { lireDetailMenage } from "@/src/domain/menage";
import { pointsSecurite } from "./points-securite";
import { detailDepuisTexte, lireDetailDetartrage } from "@/src/domain/detartrage";
import { Prisma } from "@prisma/client";
import { prisma } from "@/src/db";
import type { DossierVue, EtatDossierVue, LigneVue, PhotoVue } from "./vue";

const inclureLigne = {
  categorie: { select: { code: true } },
  devisDocument: { select: { nomFichier: true } },
  photos: { include: { photo: { select: { id: true, source: true, document: { select: { type: true } } } } } },
} satisfies Prisma.LigneInclude;

type LigneComplete = Prisma.LigneGetPayload<{ include: typeof inclureLigne }>;
type PhotoAvecDoc = { id: string; source: "EXTRAITE" | "IMPORTEE"; document: { type: string } | null };

export const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function photoVue(p: PhotoAvecDoc): PhotoVue {
  // Une photo importée n'a pas de document : elle illustre l'état à la sortie.
  return { id: p.id, role: p.document?.type === "ENTREE" ? "ENTREE" : "SORTIE", importee: p.source === "IMPORTEE" };
}

export function ligneVue(l: LigneComplete): LigneVue {
  return {
    id: l.id, piece: l.piece, ordrePiece: l.ordrePiece, ordre: l.ordre, element: l.element,
    etatEntree: l.etatEntree, obsEntree: l.obsEntree, etatSortie: l.etatSortie, obsSortie: l.obsSortie,
    travaux: l.travaux, domaine: l.domaine, categorieCode: l.categorie.code, pctLocataire: l.pctLocataire,
    pctModifie: l.pctModifie, quantite: l.quantite, unite: l.unite, prixUnitaireCentimes: l.prixUnitaireCentimes,
    surDevis: l.surDevis, montantDevisCentimes: l.montantDevisCentimes, devisDocumentId: l.devisDocumentId,
    devisNom: l.devisDocument?.nomFichier ?? null, origine: l.origine, aVerifier: l.aVerifier, detailMenage: lireDetailMenage(l.detailMenage), detailDetartrage: lireDetailDetartrage(l.detailDetartrage) ?? (l.piece === "Détartrage" && !l.detailMenage ? detailDepuisTexte(l.travaux) : null),
    photos: l.photos.map((lp) => photoVue(lp.photo)),
  };
}

export function dossierVue(d: {
  id: string; statut: DossierVue["statut"]; nom: string | null; adresseLogement: string | null; locataireNom: string | null; proprietaireNom: string | null;
  nouvelleAdresse: string | null; dateEntree: Date | null; dateSortie: Date | null; depotCentimes: number | null;
  champsAVerifier: unknown; avertissements: unknown;
}): DossierVue {
  const textes = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return {
    id: d.id, statut: d.statut, nom: d.nom, adresseLogement: d.adresseLogement, locataireNom: d.locataireNom, proprietaireNom: d.proprietaireNom,
    nouvelleAdresse: d.nouvelleAdresse, dateEntree: iso(d.dateEntree), dateSortie: iso(d.dateSortie),
    depotCentimes: d.depotCentimes, champsAVerifier: textes(d.champsAVerifier), avertissements: textes(d.avertissements),
  };
}

/** Une ligne de l'agence, prête à envoyer au navigateur ; null si elle n'existe pas ou n'est pas à l'agence. */
export async function lireLigneVue(agenceId: string, ligneId: string): Promise<LigneVue | null> {
  const l = await prisma.ligne.findFirst({ where: { id: ligneId, dossier: { agenceId } }, include: inclureLigne });
  return l ? ligneVue(l) : null;
}

/** Tout ce que l'écran du dossier affiche ; null si le dossier n'existe pas ou n'est pas à l'agence. */
export async function lireEtatDossier(agenceId: string, id: string): Promise<EtatDossierVue | null> {
  const d = await prisma.dossier.findFirst({
    where: { id, agenceId },
    include: {
      lignes: { orderBy: [{ ordrePiece: "asc" }, { ordre: "asc" }], include: inclureLigne },
      autresRetenues: { orderBy: { id: "asc" } },
      photos: { select: { id: true, source: true, page: true, document: { select: { type: true } } }, orderBy: [{ document: { type: "asc" } }, { page: "asc" }, { id: "asc" }] },
    },
  });
  if (!d) return null;
  return {
    dossier: dossierVue(d),
    securite: pointsSecurite(d.resultatIA, d.suiviSecurite, new Set(d.lignes.map((l) => l.id))),
    lignes: d.lignes.map(ligneVue),
    retenues: d.autresRetenues.map((r) => ({ id: r.id, libelle: r.libelle, montantCentimes: r.montantCentimes })),
    photos: d.photos.map(photoVue),
  };
}

export { inclureLigne };

/** Empreinte de tout ce que l'écran du dossier affiche : elle change dès qu'une donnée change. */
export function empreinteEtat(etat: EtatDossierVue): string {
  return createHash("sha1").update(JSON.stringify(etat)).digest("hex");
}
