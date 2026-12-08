import "dotenv/config";

const url = process.env.DATABASE_URL_TEST ?? "postgresql://edl:edl@localhost:5432/edl_test";
const base = new URL(url).pathname.replace(/^\//, "");
if (!base.endsWith("_test")) {
  throw new Error(`Refus : la base de test doit se terminer par _test (reçu « ${base} »).`);
}
process.env.DATABASE_URL = url;
