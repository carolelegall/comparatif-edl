/**
 * Essai d'un réglage de l'IA sur un couple d'états des lieux (pour comparer qualité, temps et coût).
 * Utilise la base et le stockage locaux, dans un compte « Essai réglages » ; les réglages viennent des variables
 * IA_MODELE_LECTURE / IA_EFFORT_LECTURE / IA_MODELE / IA_EFFORT.
 *   npx tsx scripts/essai-reglages.ts entree.pdf sortie.pdf resultat.json
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/db";
import { ClientClaude } from "../src/ia/client";
import { cleFichier, stockage } from "../src/stockage/stockage";
import { analyserDossier } from "../src/taches/analyser-dossier";

async function main() {
  const [fEntree, fSortie, sortieJson] = process.argv.slice(2);
  if (!fEntree || !fSortie || !sortieJson) throw new Error("Usage : essai-reglages.ts entree.pdf sortie.pdf resultat.json");
  const email = "essai-reglages@exemple.test";
  const agence = await prisma.agence.upsert({ where: { email }, update: {}, create: { nom: "Essai réglages", email, motDePasseHash: "x" } });
  const dossier = await prisma.dossier.create({ data: { agenceId: agence.id } });
  for (const [type, f] of [["ENTREE", fEntree], ["SORTIE", fSortie]] as const) {
    const data = readFileSync(f);
    const cle = cleFichier(agence.id, dossier.id, randomUUID(), "pdf");
    await stockage().ecrire(cle, data, "application/pdf");
    await prisma.document.create({ data: { dossierId: dossier.id, type, nomFichier: f.split("/").pop()!, cle, mime: "application/pdf", taille: data.length } });
  }
  const reglage = {
    lecture: `${process.env.IA_MODELE_LECTURE || process.env.IA_MODELE || "claude-opus-5-5"} / ${process.env.IA_EFFORT_LECTURE || process.env.IA_EFFORT || "medium"}`,
    comparaison: `${process.env.IA_MODELE || "claude-opus-5-5"} / ${process.env.IA_EFFORT || "medium"}`,
  };
  const debut = Date.now();
  await analyserDossier(dossier.id, new ClientClaude());
  const duree = Math.round((Date.now() - debut) / 1000);
  const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: { orderBy: [{ ordrePiece: "asc" }, { ordre: "asc" }] } } });
  const appels = await prisma.consommationIA.findMany({ where: { dossierId: dossier.id }, orderBy: { creeLe: "asc" } });
  const resultat = {
    reglage, dureeSecondes: duree, analyse: d.analyse, erreur: d.erreurAnalyse,
    coutUsd: appels.reduce((t, a) => t + a.coutMicroUsd, 0) / 1e6,
    appels: appels.map((a) => ({ etape: a.etape, modele: a.modele, entree: a.jetonsEntree, sortie: a.jetonsSortie, usd: a.coutMicroUsd / 1e6, secondes: Math.round(a.dureeMs / 1000) })),
    entete: { adresse: d.adresseLogement, locataire: d.locataireNom, proprietaire: d.proprietaireNom, entree: d.dateEntree, sortie: d.dateSortie, depot: d.depotCentimes },
    avertissements: d.avertissements,
    lignes: d.lignes.map((l) => ({
      piece: l.piece, element: l.element, entree: l.etatEntree, sortie: l.etatSortie, travaux: l.travaux, quantite: l.quantite, unite: l.unite,
      prix: l.prixUnitaireCentimes, surDevis: l.surDevis, pct: l.pctLocataire, origine: l.origine, aVerifier: l.aVerifier,
    })),
  };
  writeFileSync(sortieJson, JSON.stringify(resultat, null, 2));
  console.log(`${reglage.lecture} : ${d.analyse}, ${resultat.lignes.length} lignes, ${duree} s, ${resultat.coutUsd.toFixed(2)} $`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
