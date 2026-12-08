import { PgBoss } from "pg-boss";
import type { ClientIA } from "@/src/ia/client";
import { analyserDossier } from "./analyser-dossier";

const FILE = "analyse-dossier";
// policy "short" : au plus une tâche en attente par singletonKey (= dossier)
const OPTIONS_FILE = { policy: "short", retryLimit: 1, expireInSeconds: 600 } as const; // 2 tentatives, 10 min
export const LIMITE_RELANCES_FILE = OPTIONS_FILE.retryLimit;

let boss: Promise<PgBoss> | undefined;

/** Instance partagée, démarrée une seule fois (crée le schéma pg-boss et la file au besoin). */
function obtenirBoss(): Promise<PgBoss> {
  boss ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Variable d'environnement manquante : DATABASE_URL");
    const b = new PgBoss(url);
    b.on("error", (err) => console.error("pg-boss :", err));
    await b.start();
    await b.createQueue(FILE, OPTIONS_FILE);
    return b;
  })().catch((err) => {
    boss = undefined;
    throw err;
  });
  return boss;
}

/** Met l'analyse d'un dossier en file d'attente. */
export async function planifierAnalyse(dossierId: string): Promise<void> {
  await (await obtenirBoss()).send(FILE, { dossierId }, { singletonKey: dossierId });
}

/** Démarre le travailleur ; retourne la fonction d'arrêt (termine d'abord la tâche en cours). */
export async function demarrerTravailleur(ia: ClientIA): Promise<() => Promise<void>> {
  const b = await obtenirBoss();
  await b.work<{ dossierId: string }>(FILE, async ([job]) => {
    const derniereTentative = job.retryCount >= LIMITE_RELANCES_FILE;
    const { reessayer } = await analyserDossier(job.data.dossierId, ia, { derniereTentative });
    // Une panne technique fait échouer la tâche pour déclencher la 2e tentative.
    if (reessayer) throw new Error(`Analyse du dossier ${job.data.dossierId} en échec technique`);
  });
  return arreterFile;
}

export async function arreterFile(): Promise<void> {
  const courant = boss;
  boss = undefined;
  if (courant) await (await courant).stop({ graceful: true, timeout: 30_000 });
}
