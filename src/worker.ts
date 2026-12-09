import "dotenv/config";
import { verifierConfiguration } from "@/src/config/env";
import { clientIA } from "@/src/ia/client";
import { demarrerTravailleur } from "@/src/taches/file";

async function main() {
  verifierConfiguration(); // production : arrêt immédiat avec un message clair si le .env est incomplet
  const arreter = await demarrerTravailleur(clientIA());
  console.log("Travailleur d'analyse démarré.");

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      console.log(`${signal} reçu : arrêt du travailleur…`);
      arreter().then(
        () => process.exit(0),
        (err) => {
          console.error(err);
          process.exit(1);
        },
      );
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
