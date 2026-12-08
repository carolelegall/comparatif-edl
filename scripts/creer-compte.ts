import "dotenv/config";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { prisma } from "../src/db";
import { hacherMotDePasse } from "../src/auth/motdepasse";

async function main() {
  const { values } = parseArgs({ options: { nom: { type: "string" }, email: { type: "string" } } });
  if (!values.nom || !values.email) {
    console.error('Usage : npm run creer-compte -- --nom "Agence X" --email x@y.fr');
    process.exit(1);
  }
  const email = values.email.trim().toLowerCase();
  const motDePasse = randomBytes(18).toString("base64url"); // 24 caractères
  await prisma.agence.create({ data: { nom: values.nom, email, motDePasseHash: await hacherMotDePasse(motDePasse) } });
  console.log(`Compte créé : ${values.nom} <${email}>`);
  console.log(`Mot de passe (affiché une seule fois, à transmettre en main propre) : ${motDePasse}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
