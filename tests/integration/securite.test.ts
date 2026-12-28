import { prisma } from "@/src/db";
import { securiteApi } from "@/src/dossiers/securite";
import { lireEtatDossier } from "@/src/dossiers/vue-serveur";
import { categorieTest, creerAgenceTest } from "./helpers";

const json = (corps: unknown) =>
  new Request("http://x/api", { method: "POST", body: JSON.stringify(corps), headers: { "content-type": "application/json" } });
const appel = async (agenceId: string, dossierId: string, corps: Record<string, unknown>) => securiteApi(agenceId, dossierId, json(corps));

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
  it("points de l'analyse : seuls les SECURITE ; constats cochés et commentaire enregistrés ; non supprimables ; isolation", async () => {
    const { agence, autre, dossier } = await monde();
    let etat = (await lireEtatDossier(agence.id, dossier.id))!;
    expect(etat.securite.map((p) => p.element)).toEqual(["Détecteur de fumée", "Prise"]);
    expect(etat.securite[0]).toMatchObject({ cle: "0", manuel: false, piece: "Chambre", constat: "absent", commentaire: "", alterations: [], ligneId: null });

    const rep = await appel(agence.id, dossier.id, { action: "modifier", cle: "0", alterations: ["Absent", "Ne fonctionne pas"], commentaire: " 2 détecteurs " });
    expect((await rep.json()).point).toMatchObject({ alterations: ["Absent", "Ne fonctionne pas"], commentaire: "2 détecteurs" });
    await appel(agence.id, dossier.id, { action: "modifier", cle: "0", alterations: ["Absent"] });
    etat = (await lireEtatDossier(agence.id, dossier.id))!;
    expect(etat.securite[0]).toMatchObject({ alterations: ["Absent"], commentaire: "2 détecteurs" });

    expect((await appel(agence.id, dossier.id, { action: "modifier", cle: "0", alterations: ["Inconnu"] })).status).toBe(400);
    expect((await appel(agence.id, dossier.id, { action: "modifier", cle: "0", piece: "Salon" })).status).toBe(400);
    expect((await appel(agence.id, dossier.id, { action: "modifier", cle: "9", commentaire: "x" })).status).toBe(400);
    expect((await appel(agence.id, dossier.id, { action: "supprimer", cle: "0" })).status).toBe(400);
    expect((await appel(autre.id, dossier.id, { action: "modifier", cle: "0", commentaire: "x" })).status).toBe(404);
  });

  it("points ajoutés par l'agence : catégorie de la liste, localisation, modification, suppression", async () => {
    const { agence, dossier } = await monde();
    expect((await appel(agence.id, dossier.id, { action: "creer", categorie: "Inconnue", piece: "Entrée" })).status).toBe(400);
    expect((await appel(agence.id, dossier.id, { action: "creer", categorie: "Gaz", piece: " " })).status).toBe(400);
    const a = (await (await appel(agence.id, dossier.id, { action: "creer", categorie: "Gaz", piece: "Cuisine" })).json()).point;
    const b = (await (await appel(agence.id, dossier.id, { action: "creer", categorie: "DAAF", piece: "Entrée", commentaire: "absent" })).json()).point;
    expect(a).toMatchObject({ manuel: true, categorie: "Gaz", piece: "Cuisine", element: "Gaz" });
    expect(b.cle).toMatch(/^m-/);
    await appel(agence.id, dossier.id, { action: "modifier", cle: a.cle, categorie: "Électricité", piece: "Cuisine (plan de travail)", alterations: ["Déposé"] });
    let etat = (await lireEtatDossier(agence.id, dossier.id))!;
    expect(etat.securite.map((p) => `${p.element}@${p.piece}`)).toEqual([
      "Détecteur de fumée@Chambre", "Prise@Chambre", "Électricité@Cuisine (plan de travail)", "DAAF@Entrée",
    ]);
    expect(etat.securite[2].alterations).toEqual(["Déposé"]);
    expect(etat.securite[3].commentaire).toBe("absent");
    expect((await appel(agence.id, dossier.id, { action: "supprimer", cle: a.cle })).status).toBe(200);
    etat = (await lireEtatDossier(agence.id, dossier.id))!;
    expect(etat.securite).toHaveLength(3);
  });

  it("ajout au tableau : ligne « à vérifier » dans sa pièce, une seule fois ; à nouveau possible si la ligne est supprimée ; point DAAF ajouté par l'agence", async () => {
    const { agence, dossier } = await monde();
    const r = await (await appel(agence.id, dossier.id, { action: "ajouterAuTableau", cle: "0" })).json();
    expect(r.ligne).toMatchObject({ piece: "Chambre", element: "Détecteur de fumée", prixUnitaireCentimes: 3500, aVerifier: true });
    expect(r.point.ligneId).toBe(r.ligne.id);
    expect((await appel(agence.id, dossier.id, { action: "ajouterAuTableau", cle: "0" })).status).toBe(409);
    expect((await appel(agence.id, dossier.id, { action: "ajouterAuTableau", cle: "1" })).status).toBe(200);

    await prisma.ligne.delete({ where: { id: r.ligne.id } });
    expect((await lireEtatDossier(agence.id, dossier.id))!.securite[0].ligneId).toBeNull();
    expect((await appel(agence.id, dossier.id, { action: "ajouterAuTableau", cle: "0" })).status).toBe(200);

    const m = (await (await appel(agence.id, dossier.id, { action: "creer", categorie: "Garde-corps", piece: "Balcon" })).json()).point;
    await appel(agence.id, dossier.id, { action: "modifier", cle: m.cle, alterations: ["Déposé"], commentaire: "scellement descellé" });
    const l = (await (await appel(agence.id, dossier.id, { action: "ajouterAuTableau", cle: m.cle })).json()).ligne;
    expect(l).toMatchObject({ piece: "Balcon", element: "Garde-corps", aVerifier: true });
    expect(l.travaux).toBe("Mise en sécurité : Garde-corps (Déposé — scellement descellé)");
  });

  it("entretien (chaudière gaz, PAC, climatisation, ramonage) : poste d'entretien, sans vétusté", async () => {
    const { agence, dossier } = await monde();
    const sans = await prisma.categorieVetuste.upsert({ where: { code: "SANS" }, update: {}, create: { code: "SANS", libelle: "Sans vétusté", type: "SANS_VETUSTE" } });
    await prisma.poste.upsert({
      where: { code: "ENTRETIEN_ANNUEL_DE_CHAUDIERE_GAZ" }, update: { prixCentimes: 12000, surDevisParDefaut: false, categorieId: sans.id, actif: true },
      create: { code: "ENTRETIEN_ANNUEL_DE_CHAUDIERE_GAZ", libelle: "Entretien annuel de chaudière gaz (attestation)", domaine: "Chauffage", unite: "u", prixCentimes: 12000, surDevisParDefaut: false, categorieId: sans.id },
    });
    const m = (await (await appel(agence.id, dossier.id, { action: "creer", categorie: "Chaudière gaz", piece: "Cuisine" })).json()).point;
    await appel(agence.id, dossier.id, { action: "modifier", cle: m.cle, alterations: ["Entretien non justifié"] });
    const l = (await (await appel(agence.id, dossier.id, { action: "ajouterAuTableau", cle: m.cle })).json()).ligne;
    expect(l).toMatchObject({ piece: "Cuisine", element: "Chaudière gaz", travaux: "Entretien : Chaudière gaz (Entretien non justifié)", prixUnitaireCentimes: 12000, pctLocataire: 100 });
  });
});
