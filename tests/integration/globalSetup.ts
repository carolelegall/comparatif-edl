import "dotenv/config";
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

export default async function setup() {
  const url = process.env.DATABASE_URL_TEST ?? "postgresql://edl:edl@localhost:5432/edl_test";
  const base = new URL(url).pathname.replace(/^\//, "");
  if (!base.endsWith("_test")) {
    throw new Error(`Refus : la base de test doit se terminer par _test (reçu « ${base} »).`);
  }
  const client = new PrismaClient({ datasources: { db: { url } } });
  try {
    await client.$executeRawUnsafe("DROP SCHEMA IF EXISTS public CASCADE");
    await client.$executeRawUnsafe("CREATE SCHEMA public");
    await client.$executeRawUnsafe("DROP SCHEMA IF EXISTS pgboss CASCADE"); // file pg-boss recréée par les tests
  } finally {
    await client.$disconnect();
  }
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
