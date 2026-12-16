/**
 * Consommation d'IA de toutes les agences, mois par mois (pour fixer les tarifs).
 * Sur le serveur : sudo docker compose exec app npm run consommation -- [nombre de mois, 6 par défaut]
 */
import "dotenv/config";
import { consommationToutes, tauxUsdEur } from "../src/consommation/stats";
import { prisma } from "../src/db";

async function main() {
  const nbMois = Number(process.argv[2] ?? 6) || 6;
  const depuis = new Date(Date.now() - nbMois * 31 * 86_400_000);
  const taux = tauxUsdEur();
  const eur = (usd: number) => `${(usd * taux).toFixed(2).replace(".", ",")} €`;

  const donnees = await consommationToutes(depuis);
  if (donnees.length === 0) console.log("Aucune consommation enregistrée.");
  let totalAnalyses = 0;
  let totalUsd = 0;
  for (const { agence, mois } of donnees) {
    console.log(`\n${agence}`);
    for (const m of mois) {
      console.log(`  ${m.mois}  ${String(m.analyses).padStart(4)} analyses  ${eur(m.coutUsd).padStart(10)}  (${m.analyses ? eur(m.coutUsd / m.analyses) : "—"} par analyse)`);
      totalAnalyses += m.analyses;
      totalUsd += m.coutUsd;
    }
  }
  if (totalAnalyses) console.log(`\nTotal : ${totalAnalyses} analyses, ${eur(totalUsd)}, soit ${eur(totalUsd / totalAnalyses)} par analyse en moyenne.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
