import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const URL_E2E = "postgresql://edl:edl@localhost:5432/edl_e2e";

/** Remet la base e2e à zéro : schéma recréé, migrations appliquées, référentiel semé. */
export default async function globalSetup() {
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
}
