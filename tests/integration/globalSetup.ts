import { execSync } from "node:child_process";

export default function setup() {
  const url = process.env.DATABASE_URL_TEST ?? "postgresql://edl:edl@localhost:5432/edl_test";
  execSync("npx prisma migrate reset --force --skip-seed", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
}
