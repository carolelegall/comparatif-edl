import { execFileSync } from "node:child_process";
import { prisma } from "@/src/db";
import { bibliothequeApi } from "@/src/bibliotheque/api";
import { postesAgence } from "@/src/bibliotheque/postes";
import { categorieTest, creerAgenceTest } from "./helpers";

const json = (corps: unknown) =>
  new Request("http://x/api", { method: "POST", body: JSON.stringify(corps), headers: { "content-type": "application/json" } });
const appel = async (agenceId: string, corps: Record<string, unknown>) => bibliothequeApi(agenceId, json(corps));

async function monde() {
  const agence = await creerAgenceTest();
  const autre = await creerAgenceTest();
  const cat = await categorieTest();
  const code = `TEST_POSTE_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const poste = await prisma.poste.create({
    data: { code, libelle: "Rebouchage test", domaine: "Peinture", unite: "u", prixCentimes: 1000, surDevisParDefaut: false, categorieId: cat.id, aValider: false },
  });
  return { agence, autre, cat, poste };
}
const prixDe = async (agenceId: string, posteId: string) => (await postesAgence(agenceId)).find((p) => p.id === posteId);

describe("bibliothèque par agence", () => {
  it("prix d'agence : appliqué à cette agence seulement ; retour au prix commun", async () => {
    const { agence, autre, poste } = await monde();
    const r = await appel(agence.id, { action: "prix", posteId: poste.id, prix: "12,50" });
    expect(r.status).toBe(200);
    const vue = (await r.json()).postes.find((p: { id: string }) => p.id === poste.id);
    expect(vue).toMatchObject({ prixCommun: 1000, prixAgence: 1250, propre: false });
    expect((await prixDe(agence.id, poste.id))?.prixCentimes).toBe(1250);
    expect((await prixDe(autre.id, poste.id))?.prixCentimes).toBe(1000);

    await appel(agence.id, { action: "prix", posteId: poste.id, surDevis: true });
    expect(await prixDe(agence.id, poste.id)).toMatchObject({ prixCentimes: 1250, surDevisParDefaut: true });
    await appel(agence.id, { action: "prix", posteId: poste.id, prix: null, surDevis: null });
    expect(await prixDe(agence.id, poste.id)).toMatchObject({ prixCentimes: 1000, surDevisParDefaut: false });
    expect(await prisma.prixAgence.count({ where: { agenceId: agence.id } })).toBe(0);
    expect((await appel(agence.id, { action: "prix", posteId: poste.id, prix: "abc" })).status).toBe(400);
  });

  it("postes propres : créés, modifiés, supprimés par leur agence seulement, invisibles pour les autres", async () => {
    const { agence, autre, cat } = await monde();
    const nouveau = { libelle: "Porte de garage", domaine: "Menuiserie", unite: "u", prix: "450", surDevis: false, categorieCode: cat.code };
    const r = await (await appel(agence.id, { action: "creerPoste", ...nouveau })).json();
    const p = r.postes.find((x: { libelle: string }) => x.libelle === "Porte de garage");
    expect(p).toMatchObject({ propre: true, prixCommun: 45000 });
    expect(p.code).toMatch(/^AG_PORTE_DE_GARAGE_/);
    expect((await postesAgence(autre.id)).some((x) => x.id === p.id)).toBe(false);

    expect((await appel(autre.id, { action: "modifierPoste", posteId: p.id, libelle: "x" })).status).toBe(404);
    expect((await appel(autre.id, { action: "supprimerPoste", posteId: p.id })).status).toBe(404);
    await appel(agence.id, { action: "modifierPoste", posteId: p.id, libelle: "Porte de garage basculante", unite: "forfait" });
    await appel(agence.id, { action: "prix", posteId: p.id, prix: "500" });
    expect((await prixDe(agence.id, p.id))).toMatchObject({ libelle: "Porte de garage basculante", unite: "forfait", prixCentimes: 50000 });
    expect((await appel(agence.id, { action: "creerPoste", ...nouveau, categorieCode: "INCONNUE" })).status).toBe(400);
    expect((await appel(agence.id, { action: "supprimerPoste", posteId: p.id })).status).toBe(200);
    expect(await prisma.poste.count({ where: { id: p.id } })).toBe(0);
  });

  it("bibliothèque commune et grille de vétusté : réservées aux administratrices, marquées « modifié »", async () => {
    const { agence, poste, cat } = await monde();
    expect((await appel(agence.id, { action: "modifierPosteCommun", posteId: poste.id, prix: "15" })).status).toBe(403);
    expect((await appel(agence.id, { action: "modifierCategorie", categorieId: cat.id, tauxAnnuel: "12" })).status).toBe(403);
    await prisma.agence.update({ where: { id: agence.id }, data: { administrateur: true } });

    expect((await appel(agence.id, { action: "modifierPosteCommun", posteId: poste.id, prix: "15", libelle: "Rebouchage (petit trou)" })).status).toBe(200);
    expect(await prisma.poste.findUniqueOrThrow({ where: { id: poste.id } })).toMatchObject({ prixCentimes: 1500, libelle: "Rebouchage (petit trou)", modifie: true });

    const c = await (await appel(agence.id, { action: "creerPosteCommun", libelle: "Nettoyage de terrasse", domaine: "Nettoyage", unite: "m²", prix: "4", surDevis: false, categorieCode: cat.code })).json();
    const cree = await prisma.poste.findFirstOrThrow({ where: { libelle: "Nettoyage de terrasse", agenceId: null } });
    expect(cree).toMatchObject({ modifie: true, prixCentimes: 400 });
    expect(c.postes.some((p: { id: string }) => p.id === cree.id)).toBe(true);

    // Catégorie à part : celle des autres tests ne doit pas changer.
    const grille = await prisma.categorieVetuste.create({ data: { code: `TEST_GRILLE_${Date.now()}`, libelle: "Grille test", type: "LINEAIRE", dureeVieAns: 10 } });
    const r = await (await appel(agence.id, { action: "modifierCategorie", categorieId: grille.id, franchiseAns: "2", tauxAnnuel: "12,5", partResiduelle: 20 })).json();
    expect(r.categories.some((c: { id: string }) => c.id === grille.id)).toBe(true);
    expect(await prisma.categorieVetuste.findUniqueOrThrow({ where: { id: grille.id } })).toMatchObject({ franchiseAns: 2, tauxAnnuel: 12.5, partResiduelle: 20, modifie: true });
    expect((await appel(agence.id, { action: "modifierCategorie", categorieId: grille.id, tauxAnnuel: 150 })).status).toBe(400);
    void cat;
  });

  it("la mise à jour du serveur (seed) ne touche ni aux modifications des administratrices, ni aux postes des agences", { timeout: 60_000 }, async () => {
    const { agence, cat } = await monde();
    const seed = () => execFileSync("npx", ["tsx", "prisma/seed.ts"], { env: process.env, stdio: "pipe" });
    seed(); // base de test : bibliothèque et grille du fichier
    const commun = await prisma.poste.findFirstOrThrow({ where: { code: "MENAGE_A_L_HEURE" } });
    const prixAvant = commun.prixCentimes;
    await prisma.poste.update({ where: { id: commun.id }, data: { prixCentimes: 4242, modifie: true } });
    const peinture = await prisma.categorieVetuste.findUniqueOrThrow({ where: { code: "PEINTURE" } });
    await prisma.categorieVetuste.update({ where: { id: peinture.id }, data: { tauxAnnuel: 33, modifie: true } });
    const propre = await prisma.poste.create({
      data: { code: `AG_TEST_${Date.now()}`, libelle: "Poste d'agence", domaine: "Divers", unite: "u", prixCentimes: 100, surDevisParDefaut: false, categorieId: cat.id, agenceId: agence.id },
    });
    try {
      seed();
      expect((await prisma.poste.findUniqueOrThrow({ where: { id: commun.id } })).prixCentimes).toBe(4242);
      expect((await prisma.categorieVetuste.findUniqueOrThrow({ where: { id: peinture.id } })).tauxAnnuel).toBe(33);
      expect(await prisma.poste.count({ where: { id: propre.id } })).toBe(1);
    } finally {
      await prisma.poste.update({ where: { id: commun.id }, data: { prixCentimes: prixAvant, modifie: false } });
      await prisma.categorieVetuste.update({ where: { id: peinture.id }, data: { tauxAnnuel: 15, modifie: false } });
      // Le seed désactive les catégories absentes du fichier, dont celle des tests.
      await prisma.categorieVetuste.update({ where: { id: cat.id }, data: { actif: true } });
    }
  });
});

describe("nouveaux prix communs proposés aux agences", () => {
  it("chaque agence garde son tarif et voit la proposition ; accepter ou garder, un poste ou tous", async () => {
    const { agence: admin, autre, poste } = await monde();
    const troisieme = await creerAgenceTest();
    await prisma.agence.update({ where: { id: admin.id }, data: { administrateur: true } });
    // « troisieme » avait déjà son propre prix.
    await appel(troisieme.id, { action: "prix", posteId: poste.id, prix: "11" });

    await appel(admin.id, { action: "modifierPosteCommun", posteId: poste.id, prix: "14" });
    expect((await prisma.poste.findUniqueOrThrow({ where: { id: poste.id } })).prixCentimes).toBe(1400);
    // L'administratrice qui modifie adopte le nouveau prix ; les autres gardent le leur.
    expect((await prixDe(admin.id, poste.id))?.prixCentimes).toBe(1400);
    expect((await prixDe(autre.id, poste.id))?.prixCentimes).toBe(1000);
    expect((await prixDe(troisieme.id, poste.id))?.prixCentimes).toBe(1100);
    const vue = async (a: string) => (await (await appel(a, { action: "refuserProposition", posteId: "aucun" })).json()).postes.find((p: { id: string }) => p.id === poste.id);
    expect((await vue(autre.id)).proposition).toEqual({ prix: 1400, surDevis: false });
    expect((await vue(troisieme.id)).proposition).toEqual({ prix: 1400, surDevis: false });
    expect((await vue(admin.id)).proposition).toBeNull();
    expect(await prisma.prixAgence.count({ where: { agenceId: autre.id, propositionLe: { not: null } } })).toBe(1);

    await appel(autre.id, { action: "accepterProposition", posteId: poste.id });
    expect((await prixDe(autre.id, poste.id))?.prixCentimes).toBe(1400);
    expect(await prisma.prixAgence.count({ where: { agenceId: autre.id } })).toBe(0);

    await appel(troisieme.id, { action: "refuserProposition" });
    expect((await prixDe(troisieme.id, poste.id))?.prixCentimes).toBe(1100);
    expect((await vue(troisieme.id)).proposition).toBeNull();

    // Changer seulement le libellé ne propose rien.
    const compter = () => prisma.prixAgence.count({ where: { posteId: poste.id } });
    const avant = await compter();
    await appel(admin.id, { action: "modifierPosteCommun", posteId: poste.id, libelle: "Rebouchage (renommé)" });
    expect(await compter()).toBe(avant);
    expect((await vue(troisieme.id)).proposition).toBeNull();
  });
});

describe("modifier et retirer des postes de la bibliothèque commune", () => {
  it("modification complète ; suppression refusée pour un poste utilisé par l'analyse ; retrait durable sinon", { timeout: 60_000 }, async () => {
    const { agence, poste, cat } = await monde();
    await prisma.agence.update({ where: { id: agence.id }, data: { administrateur: true } });
    expect((await appel(agence.id, { action: "modifierPosteCommun", posteId: poste.id, libelle: "Nouveau libellé", domaine: "Divers", unite: "m²", categorieCode: cat.code })).status).toBe(200);
    expect(await prisma.poste.findUniqueOrThrow({ where: { id: poste.id } })).toMatchObject({ libelle: "Nouveau libellé", domaine: "Divers", unite: "m²" });

    execFileSync("npx", ["tsx", "prisma/seed.ts"], { env: process.env, stdio: "pipe" });
    await prisma.categorieVetuste.update({ where: { id: cat.id }, data: { actif: true } });
    const menage = await prisma.poste.findUniqueOrThrow({ where: { code: "MENAGE_A_L_HEURE" } });
    const r = await appel(agence.id, { action: "supprimerPosteCommun", posteId: menage.id });
    expect(r.status).toBe(400);
    expect((await r.json()).erreur).toMatch(/utilisé directement par l'analyse/);

    const tonte = await prisma.poste.findFirstOrThrow({ where: { agenceId: null, actif: true, code: { notIn: [...(await import("@/src/bibliotheque/postes-proteges")).POSTES_PROTEGES] } } });
    try {
      expect((await appel(agence.id, { action: "supprimerPosteCommun", posteId: tonte.id })).status).toBe(200);
      expect((await postesAgence(agence.id)).some((p) => p.id === tonte.id)).toBe(false);
      execFileSync("npx", ["tsx", "prisma/seed.ts"], { env: process.env, stdio: "pipe" });
      expect((await prisma.poste.findUniqueOrThrow({ where: { id: tonte.id } })).actif).toBe(false);
      expect((await appel((await creerAgenceTest()).id, { action: "supprimerPosteCommun", posteId: menage.id })).status).toBe(403);
    } finally {
      await prisma.poste.update({ where: { id: tonte.id }, data: { actif: true, modifie: false } });
      await prisma.categorieVetuste.update({ where: { id: cat.id }, data: { actif: true } });
    }
  });
});

describe("TVA des postes", () => {
  it("agence : sa TVA sur un poste commun, puis retour à la commune ; administratrice : la TVA commune", async () => {
    const { agence, autre, poste } = await monde();
    const vue = async (agenceId: string) => (await (await appel(agenceId, { action: "tva", posteId: poste.id, tva: 20 })).json()).postes.find((p: { id: string }) => p.id === poste.id);
    expect(await vue(agence.id)).toMatchObject({ tvaCommun: 10, tvaAgence: 20 });
    expect((await prixDe(agence.id, poste.id))?.tauxTva).toBe(20);
    expect((await prixDe(autre.id, poste.id))?.tauxTva).toBe(10);
    await appel(agence.id, { action: "tva", posteId: poste.id, tva: 10 });
    expect(await prisma.prixAgence.count({ where: { agenceId: agence.id, posteId: poste.id } })).toBe(0);
    expect((await appel(agence.id, { action: "tva", posteId: poste.id, tva: 7 })).status).toBe(400);
    expect((await appel(agence.id, { action: "tva", posteId: poste.id, tva: 20, commune: true })).status).toBe(403);
    await prisma.agence.update({ where: { id: agence.id }, data: { administrateur: true } });
    await appel(agence.id, { action: "tva", posteId: poste.id, tva: 0, commune: true });
    expect((await prixDe(autre.id, poste.id))?.tauxTva).toBe(0);
    expect((await prixDe(agence.id, poste.id))?.prixCentimes).toBe(1000); // le prix TTC ne change pas
  });
});
