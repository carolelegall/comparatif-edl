import { PrismaClient } from "@prisma/client";
import categories from "./donnees/categories-vetuste.json";
import postes from "./donnees/postes.json";

const prisma = new PrismaClient();

async function main() {
  const ids = new Map<string, string>();
  for (const c of categories) {
    const { id } = await prisma.categorieVetuste.upsert({
      where: { code: c.code },
      update: { libelle: c.libelle, type: c.type as "LINEAIRE" | "SANS_VETUSTE", dureeVieAns: c.dureeVieAns },
      create: { code: c.code, libelle: c.libelle, type: c.type as "LINEAIRE" | "SANS_VETUSTE", dureeVieAns: c.dureeVieAns },
    });
    ids.set(c.code, id);
  }
  for (const p of postes) {
    const categorieId = ids.get(p.categorie);
    if (!categorieId) throw new Error(`Catégorie inconnue : ${p.categorie} (poste ${p.code})`);
    const { categorie: _categorie, ...champs } = p; void _categorie;
    // Les prix déjà contrôlés par l'administratrice (aValider = false en base) ne sont pas écrasés au re-seed ;
    // un poste encore « à valider » prend le prix du fichier (et son statut de validation).
    const existant = await prisma.poste.findUnique({ where: { code: p.code }, select: { aValider: true } });
    const prix = existant?.aValider ? { prixCentimes: p.prixCentimes, aValider: p.aValider } : {};
    await prisma.poste.upsert({
      where: { code: p.code },
      update: { libelle: p.libelle, domaine: p.domaine, unite: p.unite, surDevisParDefaut: p.surDevisParDefaut, categorieId, ...prix },
      create: { ...champs, categorieId },
    });
  }
  console.log(`${categories.length} catégories, ${postes.length} postes.`);
}

main()
  .catch((e) => {
    console.error(`Échec du seed : ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
