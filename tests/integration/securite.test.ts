import { prisma } from "@/src/db";
import { ajouterPointApi, commenterPointApi } from "@/src/dossiers/securite";
import { lireEtatDossier } from "@/src/dossiers/vue-serveur";
import { categorieTest, creerAgenceTest } from "./helpers";

const json = (corps: unknown, method = "POST") =>
  new Request("http://x/api", { method, body: JSON.stringify(corps), headers: { "content-type": "application/json" } });

const constat = (element: string, extra: Record<string, unknown> = {}) => ({
  piece: "Chambre", element, type: "SECURITE", etatEntreeLibelle: "Bon état", observationEntree: null, etatSortieLibelle: "Mauvais état",
  observationSortie: "absent", travaux: "Pose d'un détecteur de fumée", domaine: "Électricité", categorieCode: "TEST",
  posteCode: "DETECTEUR_FUMEE_TEST", quantite: 1, unite: "u", prixEstimeEuros: null, photoRefs: [], incertain: false, ...extra,
});

async function monde() {
  const agence = await creerAgenceTest();
  const autre = await creerAgenceTest();
  const cat = await categorieTest();
  await prisma.categorieVetuste.upsert({ where: { code: "DEFAUT" }, update: {}, create: { code: "DEFAUT", libelle: "Défaut", type: "LINEAIRE", dureeVieAns: 10 } });
  await prisma.poste.upsert({
    where: { code: "DETECTEUR_FUMEE_TEST" }, update: {},
    create: { code: "DETECTEUR_FUMEE_TEST", libelle: "Détecteur de fumée", domaine: "Électricité", unite: "u", prixCentimes: 3500, surDevisParDefaut: false, categorieId: cat.id },
  });
  const dossier = await prisma.dossier.create({
    data: {
      agenceId: agence.id, statut: "EN_COURS", analyse: "TERMINEE",
      dateEntree: new Date("2020-01-01T00:00:00Z"), dateSortie: new Date("2023-01-01T00:00:00Z"),
      resultatIA: { horsTableau: [constat("Usure", { type: "USURE_NORMALE" }), constat("Détecteur de fumée"), constat("Prise", { observationSortie: "arrachée", posteCode: null })] },
    },
  });
  return { agence, autre, dossier };
}

describe("points de sécurité", () => {
  it("seuls les constats SECURITE sont affichés ; constats cochés et commentaire enregistrés ; isolation", async () => {
    const { agence, autre, dossier } = await monde();
    let etat = (await lireEtatDossier(agence.id, dossier.id))!;
    expect(etat.securite.map((p) => p.element)).toEqual(["Détecteur de fumée", "Prise"]);
    expect(etat.securite[0]).toMatchObject({ index: 0, piece: "Chambre", constat: "absent", commentaire: "", alterations: [], ligneId: null });

    const rep = await commenterPointApi(agence.id, dossier.id, json({ index: 0, alterations: ["Absent", "Ne fonctionne pas"], commentaire: " 2 détecteurs " }, "PATCH"));
    expect((await rep.json()).point).toMatchObject({ alterations: ["Absent", "Ne fonctionne pas"], commentaire: "2 détecteurs" });
    await commenterPointApi(agence.id, dossier.id, json({ index: 0, alterations: ["Absent"] }, "PATCH"));
    etat = (await lireEtatDossier(agence.id, dossier.id))!;
    expect(etat.securite[0]).toMatchObject({ alterations: ["Absent"], commentaire: "2 détecteurs" });

    expect((await commenterPointApi(agence.id, dossier.id, json({ index: 0, alterations: ["Inconnu"] }, "PATCH"))).status).toBe(400);
    expect((await commenterPointApi(agence.id, dossier.id, json({ index: 5, commentaire: "x" }, "PATCH"))).status).toBe(400);
    expect((await commenterPointApi(autre.id, dossier.id, json({ index: 0, commentaire: "x" }, "PATCH"))).status).toBe(404);
  });

  it("ajout au tableau : ligne chiffrée « à vérifier » dans sa pièce, une seule fois ; à nouveau possible si la ligne est supprimée", async () => {
    const { agence, dossier } = await monde();
    const r = await (await ajouterPointApi(agence.id, dossier.id, json({ index: 0 }))).json();
    expect(r.ligne).toMatchObject({ piece: "Chambre", element: "Détecteur de fumée", prixUnitaireCentimes: 3500, aVerifier: true });
    expect(r.point.ligneId).toBe(r.ligne.id);
    expect((await ajouterPointApi(agence.id, dossier.id, json({ index: 0 }))).status).toBe(409);
    // Point sans poste : ligne quand même créée (prix à saisir).
    expect((await ajouterPointApi(agence.id, dossier.id, json({ index: 1 }))).status).toBe(200);

    await prisma.ligne.delete({ where: { id: r.ligne.id } });
    expect((await lireEtatDossier(agence.id, dossier.id))!.securite[0].ligneId).toBeNull();
    expect((await ajouterPointApi(agence.id, dossier.id, json({ index: 0 }))).status).toBe(200);
  });
});
