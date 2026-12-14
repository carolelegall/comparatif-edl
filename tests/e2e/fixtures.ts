import { test as base, expect } from "@playwright/test";
import type { Analyse, Statut } from "@prisma/client";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { StockageLocal } from "@/src/stockage/stockage";
import { COOKIE_SESSION, creerSession } from "@/src/auth/session";

export type DossierSemis = {
  adresseLogement: string;
  locataireNom: string;
  proprietaireNom?: string;
  statut?: Statut;
  analyse?: Analyse;
  dateSortie?: Date | null;
  analyseDebutLe?: Date | null;
};

export type AgenceDeTest = {
  id: string;
  nom: string;
  /** Crée un dossier pour cette agence. */
  semer: (d: DossierSemis) => Promise<{ id: string }>;
  /** Crée un dossier analysé avec pièces, lignes, photos (fichiers réels), devis et retenue. */
  semerDetaille: () => Promise<DossierDetaille>;
};

export type DossierDetaille = { id: string; lignes: Record<string, string> };

const STOCKAGE_E2E = "./.donnees-e2e";

async function jpeg(couleur: string, largeur = 640, hauteur = 420) {
  return sharp({ create: { width: largeur, height: hauteur, channels: 3, background: couleur } }).jpeg().toBuffer();
}

/** Dossier de démonstration : 2 pièces, 4 lignes (une avec photos d'entrée et de sortie), 1 retenue. */
async function creerDossierDetaille(agenceId: string): Promise<DossierDetaille> {
  const [lineaire, sans] = await Promise.all([
    prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "QUINCAILLERIE" } }),
    prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "SANS" } }),
  ]);
  const dossier = await prisma.dossier.create({
    data: {
      agenceId, statut: "A_TRAITER", analyse: "TERMINEE",
      adresseLogement: "12 rue des Lilas, 44000 Nantes", locataireNom: "M. Durand",
      nouvelleAdresse: "8 allée des Tilleuls, 35000 Rennes",
      dateEntree: new Date("2020-01-01T00:00:00Z"), dateSortie: new Date("2023-01-01T00:00:00Z"),
      depotCentimes: 80000, champsAVerifier: ["dateEntree"],
      avertissements: ["2 photos écartées : trop petites"],
    },
  });
  const doc = (type: "ENTREE" | "SORTIE") =>
    prisma.document.create({
      data: { dossierId: dossier.id, type, nomFichier: `edl-${type.toLowerCase()}.pdf`, cle: `agences/${agenceId}/dossiers/${dossier.id}/${type}.pdf`, mime: "application/pdf", taille: 10 },
    });
  const [docEntree, docSortie] = [await doc("ENTREE"), await doc("SORTIE")];
  const stock = new StockageLocal(STOCKAGE_E2E);
  const photo = async (documentId: string, couleur: string, page: number) => {
    const cle = `agences/${agenceId}/dossiers/${dossier.id}/${couleur.slice(1)}-${page}.jpg`;
    await stock.ecrire(cle, await jpeg(couleur));
    return prisma.photo.create({ data: { dossierId: dossier.id, documentId, cle, source: "EXTRAITE", page } });
  };
  const pEntree = await photo(docEntree.id, "#9bb8c9", 1);
  const pSortie = await photo(docSortie.id, "#c9a98f", 2);
  await photo(docSortie.id, "#a7c9a0", 3);

  const base = { dossierId: dossier.id, etatEntree: "BE" as const, etatSortie: "ME" as const, unite: "u", quantite: 1 };
  const creer = (d: Parameters<typeof prisma.ligne.create>[0]["data"]) => prisma.ligne.create({ data: d });
  const murs = await creer({
    ...base, piece: "Salon", ordrePiece: 0, ordre: 0, element: "Murs", travaux: "Rebouchage de 6 trous et mise en peinture",
    domaine: "Revêtements — murs (peinture)", categorieId: lineaire.id, quantite: 2, unite: "m²",
    prixUnitaireCentimes: 1000, origine: "BIBLIOTHEQUE", pctLocataire: 60,
  });
  const sol = await creer({
    ...base, piece: "Salon", ordrePiece: 0, ordre: 1, element: "Parquet", etatSortie: "EU", travaux: "Ponçage et vitrification",
    domaine: "Revêtements — sols", categorieId: lineaire.id, prixUnitaireCentimes: 3000, origine: "BIBLIOTHEQUE", pctLocataire: 50,
  });
  const plaque = await creer({
    ...base, piece: "Cuisine", ordrePiece: 1, ordre: 0, element: "Plaque de cuisson", etatEntree: "NC", travaux: "Remplacement de la plaque",
    domaine: "Équipements", categorieId: sans.id, prixUnitaireCentimes: 5000, origine: "ESTIME_IA", pctLocataire: 100, aVerifier: true,
  });
  const robinet = await creer({
    ...base, piece: "Cuisine", ordrePiece: 1, ordre: 1, element: "Robinet", travaux: "Remplacement du mitigeur",
    domaine: "Plomberie", categorieId: sans.id, prixUnitaireCentimes: 4000, origine: "BIBLIOTHEQUE", pctLocataire: 100,
  });
  for (const p of [pEntree, pSortie]) await prisma.lignePhoto.create({ data: { ligneId: murs.id, photoId: p.id } });
  await prisma.autreRetenue.create({ data: { dossierId: dossier.id, libelle: "Ménage", montantCentimes: 5000 } });
  return { id: dossier.id, lignes: { Murs: murs.id, Parquet: sol.id, Plaque: plaque.id, Robinet: robinet.id } };
}

let compteur = 0;

/**
 * Fixture `agence` : crée une agence + une session en base, pose le cookie `session`
 * sur le contexte du navigateur (page déjà connectée), expose `semer` pour ajouter des dossiers.
 */
export const test = base.extend<{ agence: AgenceDeTest }>({
  agence: async ({ context, baseURL }, fournir) => {
    const n = ++compteur;
    const nom = `Agence Test ${n}`;
    const agence = await prisma.agence.create({
      data: { nom, email: `agence-${Date.now()}-${n}@example.test`, motDePasseHash: "non-utilisé" },
    });
    const jeton = await creerSession(agence.id, null, "playwright");
    await context.addCookies([{ name: COOKIE_SESSION, value: jeton, url: baseURL! }]);
    await fournir({
      id: agence.id,
      nom,
      semerDetaille: () => creerDossierDetaille(agence.id),
      semer: (d) =>
        prisma.dossier.create({
          data: { statut: "A_TRAITER", analyse: "TERMINEE", ...d, agenceId: agence.id },
          select: { id: true },
        }),
    });
    await prisma.agence.delete({ where: { id: agence.id } });
  },
});

export { expect };
