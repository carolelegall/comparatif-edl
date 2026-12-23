import { prisma } from "@/src/db";
import { bibliothequeApi } from "@/src/bibliotheque/api";
import { categoriesVetusteAgence, lireGrilleAgence } from "@/src/bibliotheque/vetuste-agence";
import { creerAgenceTest } from "./helpers";

const appel = (agenceId: string, corps: Record<string, unknown>) =>
  bibliothequeApi(agenceId, new Request("http://x/api", { method: "POST", body: JSON.stringify(corps), headers: { "content-type": "application/json" } }));
const grilleDe = async (agenceId: string, id: string) => (await lireGrilleAgence(agenceId)).find((c) => c.id === id)!;
const calculDe = async (agenceId: string, id: string) => (await categoriesVetusteAgence(agenceId)).find((c) => c.id === id)!;

async function monde() {
  const agence = await creerAgenceTest();
  const autre = await creerAgenceTest();
  const admin = await prisma.agence.update({ where: { id: (await creerAgenceTest()).id }, data: { administrateur: true } });
  const cat = await prisma.categorieVetuste.create({
    data: { code: `TEST_VA_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, libelle: "Peinture test", type: "LINEAIRE", dureeVieAns: 10, franchiseAns: 1, tauxAnnuel: 10, partResiduelle: 10 },
  });
  return { agence, autre, admin, cat };
}

describe("grille de vétusté par agence", () => {
  it("valeurs de l'agence : utilisées pour ses calculs seulement ; rétablir revient à la grille commune", async () => {
    const { agence, autre, cat } = await monde();
    const r = await appel(agence.id, { action: "vetuste", categorieId: cat.id, tauxAnnuel: "15" });
    expect(r.status).toBe(200);
    expect((await r.json()).grille.find((c: { id: string }) => c.id === cat.id)).toMatchObject({ tauxAnnuel: 15, franchiseAns: 1, personnalisee: true, commune: { tauxAnnuel: 10 } });
    expect((await calculDe(agence.id, cat.id)).tauxAnnuel).toBe(15);
    expect((await calculDe(autre.id, cat.id)).tauxAnnuel).toBe(10);
    await appel(agence.id, { action: "retablirVetuste", categorieId: cat.id });
    expect(await grilleDe(agence.id, cat.id)).toMatchObject({ tauxAnnuel: 10, personnalisee: false });
  });

  it("modification commune : proposée aux autres agences, qui gardent leurs valeurs ; accepter ou garder", async () => {
    const { agence, autre, admin, cat } = await monde();
    await appel(autre.id, { action: "vetuste", categorieId: cat.id, dureeVieAns: "8" });
    expect((await appel(admin.id, { action: "modifierCategorie", categorieId: cat.id, tauxAnnuel: "12" })).status).toBe(200);

    // Agence qui suivait la grille commune : garde 10 %, se voit proposer 12 %.
    expect(await grilleDe(agence.id, cat.id)).toMatchObject({ tauxAnnuel: 10, proposition: { tauxAnnuel: 12, dureeVieAns: 10 } });
    expect((await calculDe(agence.id, cat.id)).tauxAnnuel).toBe(10);
    // Agence qui avait ses valeurs : les garde, voit aussi la proposition.
    expect(await grilleDe(autre.id, cat.id)).toMatchObject({ dureeVieAns: 8, tauxAnnuel: 10, proposition: { tauxAnnuel: 12 } });
    // L'administratrice adopte la nouvelle valeur.
    expect(await grilleDe(admin.id, cat.id)).toMatchObject({ tauxAnnuel: 12, proposition: null });

    await appel(agence.id, { action: "accepterPropositionVetuste", categorieId: cat.id });
    expect(await grilleDe(agence.id, cat.id)).toMatchObject({ tauxAnnuel: 12, proposition: null, personnalisee: false });
    await appel(autre.id, { action: "refuserPropositionVetuste" });
    expect(await grilleDe(autre.id, cat.id)).toMatchObject({ dureeVieAns: 8, tauxAnnuel: 10, proposition: null });
  });

  it("refus : catégorie sans vétusté, valeur hors limites", async () => {
    const { agence } = await monde();
    const sans = await prisma.categorieVetuste.findFirstOrThrow({ where: { type: "SANS_VETUSTE", actif: true } });
    expect((await appel(agence.id, { action: "vetuste", categorieId: sans.id, tauxAnnuel: "5" })).status).toBe(400);
    const { cat } = await monde();
    expect((await appel(agence.id, { action: "vetuste", categorieId: cat.id, tauxAnnuel: 150 })).status).toBe(400);
  });
});
