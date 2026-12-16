import { EXPIRATION_TACHE_S } from "@/src/taches/limites";
import { prisma } from "@/src/db";
import { arreterFile, planifierAnalyse } from "@/src/taches/file";

afterAll(async () => {
  await arreterFile();
});

describe("planifierAnalyse", () => {
  it("met une tâche en file", async () => {
    const id = `dossier-${Date.now()}`;
    await planifierAnalyse(id);
    const lignes = await prisma.$queryRawUnsafe<{ data: { dossierId: string }; retry_limit: number; expire_seconds: number }[]>(
      `SELECT data, retry_limit, expire_seconds FROM pgboss.job WHERE name = 'analyse-dossier' AND data->>'dossierId' = $1`,
      id,
    );
    expect(lignes).toHaveLength(1);
    expect(lignes[0].retry_limit).toBe(1);
    expect(lignes[0].expire_seconds).toBe(EXPIRATION_TACHE_S);
  });

  it("une seule tâche en attente par dossier", async () => {
    const id = `dossier-unique-${Date.now()}`;
    await planifierAnalyse(id);
    await planifierAnalyse(id);
    const [{ n }] = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM pgboss.job WHERE name = 'analyse-dossier' AND data->>'dossierId' = $1`,
      id,
    );
    expect(n).toBe(1);
  });
});
