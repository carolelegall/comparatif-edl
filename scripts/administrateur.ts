/**
 * Donne (ou retire) le rôle d'administratrice de chiffrEDL à un compte : bibliothèque commune et grille de vétusté.
 * Sur le serveur : sudo docker compose exec app npm run administrateur -- --email adresse@exemple.fr [--retirer]
 * Sans argument : liste les administratrices.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { prisma } from "../src/db";

async function main() {
  const { values } = parseArgs({ options: { email: { type: "string" }, retirer: { type: "boolean", default: false } } });

  if (!values.email) {
    const admins = await prisma.agence.findMany({ where: { administrateur: true }, select: { nom: true, email: true } });
    console.log(admins.length ? admins.map((a) => `${a.nom} <${a.email}>`).join("\n") : "Aucune administratrice.");
  } else {
    const email = values.email.trim().toLowerCase();
    const a = await prisma.agence.findUnique({ where: { email } });
    if (!a) {
      console.error(`Aucun compte avec l'adresse ${email}.`);
      process.exitCode = 1;
    } else {
      await prisma.agence.update({ where: { id: a.id }, data: { administrateur: !values.retirer } });
      console.log(`${a.nom} <${email}> : ${values.retirer ? "n'est plus administratrice" : "est maintenant administratrice"}. Le menu « Administration » apparaît au prochain chargement de page.`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
