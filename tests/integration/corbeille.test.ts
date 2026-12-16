import { prisma } from "@/src/db";
import { archiver, mettreALaCorbeille, purgerCorbeille, restaurer } from "@/src/dossiers/corbeille";
import { compteurs, creerDossier, listerDossiers, NonTrouve } from "@/src/dossiers/depot";
import { creerAgenceTest } from "./helpers";

const JOUR = 24 * 60 * 60 * 1000;

test("archives et corbeille : listes, compteurs, restauration, isolation", async () => {
  const a = await creerAgenceTest(); const b = await creerAgenceTest();
  const d1 = await creerDossier(a.id, { adresseLogement: "1 rue Une" });
  const d2 = await creerDossier(a.id, { adresseLogement: "2 rue Deux" });
  await archiver(a.id, d1.id, true);
  await mettreALaCorbeille(a.id, d2.id);
  await expect(archiver(b.id, d1.id, false)).rejects.toThrow(NonTrouve);
  await expect(restaurer(a.id, d1.id)).rejects.toThrow(NonTrouve); // pas dans la corbeille
  expect(await listerDossiers(a.id, {})).toHaveLength(0);
  expect((await listerDossiers(a.id, { rangement: "ARCHIVES" })).map((d) => d.id)).toEqual([d1.id]);
  expect((await listerDossiers(a.id, { rangement: "CORBEILLE" })).map((d) => d.id)).toEqual([d2.id]);
  expect((await compteurs(a.id)).aTraiter).toBe(0);
  await restaurer(a.id, d2.id);
  expect((await listerDossiers(a.id, {})).map((d) => d.id)).toEqual([d2.id]);
});

test("purge : seuls les dossiers restés plus de 30 jours dans la corbeille sont effacés", async () => {
  const a = await creerAgenceTest();
  const vieux = await creerDossier(a.id, {});
  const recent = await creerDossier(a.id, {});
  const maintenant = new Date();
  await prisma.dossier.update({ where: { id: vieux.id }, data: { supprimeLe: new Date(maintenant.getTime() - 31 * JOUR) } });
  await prisma.dossier.update({ where: { id: recent.id }, data: { supprimeLe: new Date(maintenant.getTime() - 29 * JOUR) } });
  expect(await purgerCorbeille(maintenant)).toBeGreaterThanOrEqual(1);
  expect(await prisma.dossier.count({ where: { id: vieux.id } })).toBe(0);
  expect(await prisma.dossier.count({ where: { id: recent.id } })).toBe(1);
});
