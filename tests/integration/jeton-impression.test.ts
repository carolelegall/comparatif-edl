import { hashJeton } from "@/src/auth/jetons";
import { prisma } from "@/src/db";
import { consommerJetonImpression, creerJetonImpression } from "@/src/export/jeton-impression";
import { creerAgenceTest } from "./helpers";

async function dossierDe(agenceId: string) {
  return prisma.dossier.create({ data: { agenceId } });
}

describe("jeton d'impression", () => {
  it("est à usage unique : la deuxième consommation échoue", async () => {
    const agence = await creerAgenceTest();
    const d = await dossierDe(agence.id);
    const jeton = await creerJetonImpression(agence.id, d.id);
    expect(jeton).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 octets en base64url
    expect(await consommerJetonImpression(jeton, d.id)).toEqual({ agenceId: agence.id });
    expect(await consommerJetonImpression(jeton, d.id)).toBeNull();
  });

  it("ne stocke que l'empreinte du jeton", async () => {
    const agence = await creerAgenceTest();
    const d = await dossierDe(agence.id);
    const jeton = await creerJetonImpression(agence.id, d.id);
    const ligne = await prisma.jetonImpression.findFirstOrThrow({ where: { dossierId: d.id } });
    expect(ligne.hash).toBe(hashJeton(jeton));
    expect(ligne.hash).not.toContain(jeton);
    expect(ligne.expireLe.getTime() - Date.now()).toBeLessThanOrEqual(60_000);
  });

  it("refuse un jeton expiré", async () => {
    const agence = await creerAgenceTest();
    const d = await dossierDe(agence.id);
    const jeton = await creerJetonImpression(agence.id, d.id);
    await prisma.jetonImpression.updateMany({ where: { dossierId: d.id }, data: { expireLe: new Date(Date.now() - 1000) } });
    expect(await consommerJetonImpression(jeton, d.id)).toBeNull();
  });

  it("refuse un autre dossier, sans consommer le jeton", async () => {
    const agence = await creerAgenceTest();
    const d1 = await dossierDe(agence.id);
    const d2 = await dossierDe(agence.id);
    const jeton = await creerJetonImpression(agence.id, d1.id);
    expect(await consommerJetonImpression(jeton, d2.id)).toBeNull();
    expect(await consommerJetonImpression(jeton, d1.id)).toEqual({ agenceId: agence.id });
  });

  it("refuse un jeton inconnu", async () => {
    expect(await consommerJetonImpression("inconnu", "x")).toBeNull();
  });

  it("deux consommations simultanées : une seule réussit", async () => {
    const agence = await creerAgenceTest();
    const d = await dossierDe(agence.id);
    const jeton = await creerJetonImpression(agence.id, d.id);
    const r = await Promise.all(Array.from({ length: 5 }, () => consommerJetonImpression(jeton, d.id)));
    expect(r.filter(Boolean)).toHaveLength(1);
  });

  it("purge les jetons expirés à la création d'un nouveau", async () => {
    const agence = await creerAgenceTest();
    const d = await dossierDe(agence.id);
    await creerJetonImpression(agence.id, d.id);
    await prisma.jetonImpression.updateMany({ where: { dossierId: d.id }, data: { expireLe: new Date(Date.now() - 3600_000) } });
    await creerJetonImpression(agence.id, d.id);
    expect(await prisma.jetonImpression.count({ where: { dossierId: d.id } })).toBe(1);
  });

  it("est supprimé avec le dossier", async () => {
    const agence = await creerAgenceTest();
    const d = await dossierDe(agence.id);
    await creerJetonImpression(agence.id, d.id);
    await prisma.dossier.delete({ where: { id: d.id } });
    expect(await prisma.jetonImpression.count({ where: { dossierId: d.id } })).toBe(0);
  });
});
