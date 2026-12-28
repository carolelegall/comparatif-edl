import { prisma } from "@/src/db";
import { ajouterLigneApi, deplacerLigneApi } from "@/src/dossiers/api-lignes";
import { categorieTest, creerAgenceTest } from "./helpers";

const json = (corps: unknown) =>
  new Request("http://x/api", { method: "POST", body: JSON.stringify(corps), headers: { "content-type": "application/json" } });

async function monde() {
  const agence = await creerAgenceTest();
  const cat = await categorieTest();
  await prisma.categorieVetuste.upsert({ where: { code: "DEFAUT" }, update: {}, create: { code: "DEFAUT", libelle: "Défaut", type: "LINEAIRE", dureeVieAns: 10 } });
  const dossier = await prisma.dossier.create({ data: { agenceId: agence.id, statut: "EN_COURS", analyse: "TERMINEE" } });
  const base = { dossierId: dossier.id, etatEntree: "BE" as const, etatSortie: "ME" as const, unite: "u", quantite: 1, travaux: "t", domaine: "d", categorieId: cat.id, origine: "MODIFIE" as const };
  const l = (piece: string, ordrePiece: number, ordre: number, element: string) => prisma.ligne.create({ data: { ...base, piece, ordrePiece, ordre, element } });
  await l("Salon", 0, 0, "Murs");
  await l("Salon", 0, 1, "Parquet");
  await l("Cuisine", 1, 0, "Robinet");
  await l("Ménage", 2, 0, "Ménage de l'ensemble du logement");
  await l("Prise en charge et déplacement", 3, 0, "Forfait");
  return { agence, dossier };
}
const ordre = async (dossierId: string) =>
  (await prisma.ligne.findMany({ where: { dossierId }, orderBy: [{ ordrePiece: "asc" }, { ordre: "asc" }] })).map((x) => `${x.piece}:${x.element}`);
const id = async (dossierId: string, element: string) => (await prisma.ligne.findFirstOrThrow({ where: { dossierId, element } })).id;

describe("place des lignes", () => {
  it("nouvelle pièce : avec les autres pièces, avant le ménage et le déplacement", async () => {
    const { agence, dossier } = await monde();
    expect((await ajouterLigneApi(agence.id, dossier.id, json({ piece: "Chambre 1", element: "Porte" }))).status).toBe(200);
    expect(await ordre(dossier.id)).toEqual([
      "Salon:Murs", "Salon:Parquet", "Cuisine:Robinet", "Chambre 1:Porte", "Ménage:Ménage de l'ensemble du logement", "Prise en charge et déplacement:Forfait",
    ]);
  });

  it("monter, descendre, changer de pièce ; les blocs ne bougent pas", async () => {
    const { agence, dossier } = await monde();
    const murs = await id(dossier.id, "Murs");
    const r = await (await deplacerLigneApi(agence.id, murs, json({ sens: "bas" }))).json();
    expect(r.lignes).toHaveLength(2);
    expect((await ordre(dossier.id)).slice(0, 2)).toEqual(["Salon:Parquet", "Salon:Murs"]);
    expect((await (await deplacerLigneApi(agence.id, murs, json({ sens: "bas" }))).json()).lignes).toEqual([]); // déjà la dernière

    await deplacerLigneApi(agence.id, await id(dossier.id, "Robinet"), json({ piece: "Salon" }));
    expect((await ordre(dossier.id)).slice(0, 3)).toEqual(["Salon:Parquet", "Salon:Murs", "Salon:Robinet"]);

    await deplacerLigneApi(agence.id, murs, json({ piece: "Entrée" }));
    expect(await ordre(dossier.id)).toEqual([
      "Salon:Parquet", "Salon:Robinet", "Entrée:Murs", "Ménage:Ménage de l'ensemble du logement", "Prise en charge et déplacement:Forfait",
    ]);
    expect((await deplacerLigneApi(agence.id, await id(dossier.id, "Forfait"), json({ piece: "Salon" }))).status).toBe(400);
    expect((await deplacerLigneApi(agence.id, murs, json({ piece: "Ménage" }))).status).toBe(400);
  });

  it("glisser-déposer : à la place de la ligne visée, dans sa pièce ou une autre", async () => {
    const { agence, dossier } = await monde();
    const robinet = await id(dossier.id, "Robinet");
    await deplacerLigneApi(agence.id, robinet, json({ versLigne: await id(dossier.id, "Parquet") }));
    expect((await ordre(dossier.id)).slice(0, 3)).toEqual(["Salon:Murs", "Salon:Robinet", "Salon:Parquet"]);
    // Dans la même pièce, vers le bas : juste après la ligne visée.
    await deplacerLigneApi(agence.id, await id(dossier.id, "Murs"), json({ versLigne: await id(dossier.id, "Parquet") }));
    expect((await ordre(dossier.id)).slice(0, 3)).toEqual(["Salon:Robinet", "Salon:Parquet", "Salon:Murs"]);
    expect((await deplacerLigneApi(agence.id, robinet, json({ versLigne: await id(dossier.id, "Forfait") }))).status).toBe(400);
  });

  it("isolation : la ligne d'une autre agence est introuvable", async () => {
    const { dossier } = await monde();
    const autre = await creerAgenceTest();
    expect((await deplacerLigneApi(autre.id, await id(dossier.id, "Murs"), json({ sens: "bas" }))).status).toBe(404);
  });
});
