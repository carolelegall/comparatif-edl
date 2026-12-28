import "dotenv/config";
import { verifierConfiguration } from "@/src/config/env";
import { clientIA } from "@/src/ia/client";
import { purgerCorbeille } from "@/src/dossiers/corbeille";
import { demarrerTravailleur } from "@/src/taches/file";

async function main() {
  verifierConfiguration(); // production : arrêt immédiat avec un message clair si le .env est incomplet
  const arreterAnalyses = await demarrerTravailleur(clientIA());
  console.log("Travailleur d'analyse démarré.");

  // Corbeille : les dossiers supprimés depuis plus de 30 jours sont effacés (au démarrage puis toutes les heures).
  const purger = () =>
    purgerCorbeille().then(
      (n) => n > 0 && console.log(`Corbeille : ${n} dossier(s) effacé(s) définitivement.`),
      (err) => console.error("Corbeille : purge impossible", err),
    );
  void purger();
  const minuteur = setInterval(purger, 60 * 60 * 1000);
  const arreter = async () => {
    clearInterval(minuteur);
    await arreterAnalyses();
  };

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
