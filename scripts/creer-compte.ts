import "dotenv/config";
import { parseArgs } from "node:util";
import { prisma } from "../src/db";
import { creerAgence } from "../src/agence/creer";
import { envoyerInvitation } from "../src/auth/reinitialisation";

/**
 * Crée un compte et envoie à la personne un e-mail d'invitation pour choisir elle-même son mot de passe.
 * Si l'e-mail ne part pas (ou avec --afficher-mot-de-passe), le mot de passe provisoire est affiché une seule fois.
 */
async function main() {
  const { values } = parseArgs({
    options: { nom: { type: "string" }, email: { type: "string" }, "afficher-mot-de-passe": { type: "boolean" } },
  });
  if (!values.nom || !values.email) {
    console.error('Usage : npm run creer-compte -- --nom "Agence X" --email x@y.fr [--afficher-mot-de-passe]');
    process.exit(1);
  }
  const { id, email, motDePasse } = await creerAgence(values.nom, values.email);
  console.log(`Compte créé : ${values.nom} <${email}>`);
  let invitationEnvoyee = false;
  try {
    await envoyerInvitation(id);
    invitationEnvoyee = true;
    console.log(`Invitation envoyée à ${email} : la personne choisit elle-même son mot de passe (lien valable 7 jours).`);
  } catch (e) {
    console.error(`L'e-mail d'invitation n'a pas pu être envoyé (${e instanceof Error ? e.message : e}).`);
  }
  if (!invitationEnvoyee || values["afficher-mot-de-passe"]) {
    console.log(`Mot de passe provisoire (affiché une seule fois, à transmettre en main propre) : ${motDePasse}`);
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
