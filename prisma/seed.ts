import { PrismaClient } from "@prisma/client";
import categories from "./donnees/categories-vetuste.json";
import postes from "./donnees/postes.json";

const prisma = new PrismaClient();

type Cat = (typeof categories)[number];
const grille = (c: Cat) => ({
  libelle: c.libelle, type: c.type as "LINEAIRE" | "SANS_VETUSTE", dureeVieAns: c.dureeVieAns,
  franchiseAns: c.franchiseAns, tauxAnnuel: c.tauxAnnuel, partResiduelle: c.partResiduelle,
});

async function main() {
  const ids = new Map<string, string>();
  for (const c of categories) {
    // Une catégorie modifiée par une administratrice (page « Grille de vétusté ») n'est plus remplacée par le fichier.
    const existante = await prisma.categorieVetuste.findUnique({ where: { code: c.code }, select: { modifie: true } });
    const { id } = await prisma.categorieVetuste.upsert({
      where: { code: c.code },
      update: existante?.modifie ? { actif: true } : { ...grille(c), actif: true },
      create: { code: c.code, ...grille(c), actif: true },
    });
    ids.set(c.code, id);
  }
  // Catégories qui ne figurent plus dans le fichier : gardées pour les dossiers existants, mais plus proposées à l'IA.
  await prisma.categorieVetuste.updateMany({ where: { code: { notIn: categories.map((c) => c.code) } }, data: { actif: false } });
  for (const p of postes) {
    const categorieId = ids.get(p.categorie);
    if (!categorieId) throw new Error(`Catégorie inconnue : ${p.categorie} (poste ${p.code})`);
    const { categorie: _categorie, ...champs } = p; void _categorie;
    // Les prix déjà contrôlés par l'administratrice (aValider = false en base) ne sont pas écrasés au re-seed ;
    // un poste encore « à valider » prend le prix du fichier (et son statut de validation).
    const existant = await prisma.poste.findUnique({ where: { code: p.code }, select: { aValider: true, modifie: true } });
    // Poste modifié par une administratrice (page « Bibliothèque commune ») : plus jamais remplacé par le fichier.
    if (existant?.modifie) continue;
    const prix = existant?.aValider ? { prixCentimes: p.prixCentimes, aValider: p.aValider } : {};
    await prisma.poste.upsert({
      where: { code: p.code },
      update: { libelle: p.libelle, domaine: p.domaine, unite: p.unite, surDevisParDefaut: p.surDevisParDefaut, tauxTva: p.tauxTva, categorieId, ...prix },
      create: { ...champs, categorieId },
    });
  }
  // Le fichier fait foi : un poste qui n'y figure plus est retiré (les lignes de dossier qui l'utilisaient gardent leur prix).
  // Seuls les postes communs venus du fichier sont concernés : ni ceux des agences, ni ceux ajoutés ou modifiés par une administratrice.
  const retires = await prisma.poste.deleteMany({ where: { agenceId: null, modifie: false, code: { notIn: postes.map((p) => p.code) } } });
  console.log(`${categories.length} catégories, ${postes.length} postes${retires.count ? `, ${retires.count} retirés` : ""}.`);
}

main()
  .catch((e) => {
    console.error(`Échec du seed : ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
