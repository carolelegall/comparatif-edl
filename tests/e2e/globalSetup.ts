import { execSync, spawn } from "node:child_process";
import path from "node:path";
import { SMTPServer } from "smtp-server";
import { PrismaClient } from "@prisma/client";
import { enregistrerMailCapture, PORT_SMTP_E2E, viderMailsCaptures } from "./mails";

const URL_E2E = "postgresql://edl:edl@localhost:5432/edl_e2e";

/** Remet la base e2e à zéro : schéma recréé, migrations appliquées, référentiel semé. */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const base = new URL(URL_E2E).pathname.replace(/^\//, "");
  if (!base.endsWith("_e2e")) throw new Error(`Refus : la base e2e doit se terminer par _e2e (reçu « ${base} »).`);

  const admin = new PrismaClient({ datasources: { db: { url: URL_E2E.replace(/\/edl_e2e$/, "/postgres") } } });
  try {
    const existe = await admin.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM pg_database WHERE datname = '${base}'`);
    if (existe.length === 0) await admin.$executeRawUnsafe(`CREATE DATABASE "${base}"`);
  } finally {
    await admin.$disconnect();
  }

  const client = new PrismaClient({ datasources: { db: { url: URL_E2E } } });
  try {
    await client.$executeRawUnsafe("DROP SCHEMA IF EXISTS public CASCADE");
    await client.$executeRawUnsafe("CREATE SCHEMA public");
    await client.$executeRawUnsafe("DROP SCHEMA IF EXISTS pgboss CASCADE");
  } finally {
    await client.$disconnect();
  }
  const env = { ...process.env, DATABASE_URL: URL_E2E };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx prisma db seed", { env, stdio: "pipe" });

  const arreterTravailleur = await demarrerTravailleur(env);
  const arreterSmtp = await demarrerSmtp();
  return async () => {
    await arreterTravailleur();
    await arreterSmtp();
  };
}

/**
 * Serveur SMTP local qui capture les courriels envoyés par l'application (code de connexion) dans un fichier lu par les tests.
 * Sans authentification obligatoire ni STARTTLS : l'application tourne en production et ne peut pas utiliser le transport mémoire.
 */
async function demarrerSmtp(): Promise<() => Promise<void>> {
  viderMailsCaptures();
  const serveur = new SMTPServer({
    authOptional: true,
    disabledCommands: ["STARTTLS", "AUTH"],
    logger: false,
    onData(flux, session, fin) {
      const morceaux: Buffer[] = [];
      flux.on("data", (m: Buffer) => morceaux.push(m));
      flux.on("end", () => {
        enregistrerMailCapture({ a: session.envelope.rcptTo.map((r) => r.address.toLowerCase()), brut: Buffer.concat(morceaux).toString("utf8") });
        fin();
      });
    },
  });
  await new Promise<void>((resolve, reject) => {
    serveur.once("error", reject);
    serveur.listen(PORT_SMTP_E2E, "127.0.0.1", resolve);
  });
  return () => new Promise<void>((resolve) => serveur.close(() => resolve()));
}

/** Lance le travailleur d'analyse (IA simulée) sur la base e2e ; attend qu'il soit prêt. Retourne l'arrêt. */
async function demarrerTravailleur(env: NodeJS.ProcessEnv): Promise<() => Promise<void>> {
  const tsx = path.resolve("node_modules/.bin/tsx");
  const proc = spawn(tsx, ["src/worker.ts"], {
    env: { ...env, IA_FAUSSE: "1", STOCKAGE: "local", STOCKAGE_DIR: "./.donnees-e2e" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let sortie = "";
  const pret = new Promise<void>((resolve, reject) => {
    const delai = setTimeout(() => reject(new Error(`Le travailleur n'a pas démarré :\n${sortie}`)), 60_000);
    proc.stdout.on("data", (d: Buffer) => {
      sortie += d;
      if (sortie.includes("Travailleur d'analyse démarré")) {
        clearTimeout(delai);
        resolve();
      }
    });
    proc.stderr.on("data", (d: Buffer) => (sortie += d));
    proc.on("exit", (code) => reject(new Error(`Le travailleur s'est arrêté (code ${code}) :\n${sortie}`)));
  });
  await pret;
  return async () => {
    if (proc.exitCode !== null) return;
    const fini = new Promise<void>((r) => proc.once("exit", () => r()));
    proc.kill("SIGTERM");
    await Promise.race([fini, new Promise((r) => setTimeout(r, 15_000))]);
    if (proc.exitCode === null) proc.kill("SIGKILL");
  };
}
