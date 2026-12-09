import "dotenv/config";
import { parseArgs } from "node:util";
import { prisma } from "../src/db";
import { creerAgence } from "../src/agence/creer";

async function main() {
  const { values } = parseArgs({ options: { nom: { type: "string" }, email: { type: "string" } } });
  if (!values.nom || !values.email) {
    console.error('Usage : npm run creer-compte -- --nom "Agence X" --email x@y.fr');
    process.exit(1);
  }
  const { email, motDePasse } = await creerAgence(values.nom, values.email);
  console.log(`Compte créé : ${values.nom} <${email}>`);
  console.log(`Mot de passe (affiché une seule fois, à transmettre en main propre) : ${motDePasse}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
