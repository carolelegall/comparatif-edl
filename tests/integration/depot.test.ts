import { prisma } from "@/src/db";
import {
  NonTrouve, listerDossiers, compteurs, lireDossier, creerDossier, majDossier, supprimerDossier,
  majLigne, ajouterLigne, supprimerLigne, ajouterAutreRetenue, supprimerAutreRetenue,
  dossiersAnalysesDuMois,
} from "@/src/dossiers/depot";
import { creerAgenceTest, categorieTest } from "./helpers";

const ligneData = (categorieId: string) => ({
  piece: "Salon", ordrePiece: 0, ordre: 0, element: "Mur", etatEntree: "BE" as const,
  etatSortie: "ME" as const, travaux: "Peinture", domaine: "Peinture", categorieId,
  pctModifie: false, quantite: 1, unite: "u", surDevis: false, origine: "BIBLIOTHEQUE" as const,
  aVerifier: false,
});

test("isolation", async () => {
  const a = await creerAgenceTest(); const b = await creerAgenceTest();
  const d = await creerDossier(a.id, {});
  expect(await lireDossier(b.id, d.id)).toBeNull();
  expect(await lireDossier(a.id, d.id)).not.toBeNull();
  await expect(supprimerDossier(b.id, d.id)).rejects.toThrow(NonTrouve);
  await expect(majDossier(b.id, d.id, { locataireNom: "X" })).rejects.toThrow(NonTrouve);
  expect((await lireDossier(a.id, d.id))?.locataireNom).toBeNull();
  expect(await listerDossiers(b.id, {})).toHaveLength(0);
});

test("isolation des lignes et retenues", async () => {
  const a = await creerAgenceTest(); const b = await creerAgenceTest();
  const cat = await categorieTest();
  const d = await creerDossier(a.id, {});
  await expect(ajouterLigne(b.id, d.id, ligneData(cat.id))).rejects.toThrow(NonTrouve);
  const l = await ajouterLigne(a.id, d.id, ligneData(cat.id));
  await expect(majLigne(b.id, l.id, { piece: "Hack" })).rejects.toThrow(NonTrouve);
  await expect(supprimerLigne(b.id, l.id)).rejects.toThrow(NonTrouve);
  const r = await ajouterAutreRetenue(a.id, d.id, { libelle: "Ménage", montantCentimes: 5000 });
  await expect(ajouterAutreRetenue(b.id, d.id, { libelle: "x", montantCentimes: 1 })).rejects.toThrow(NonTrouve);
  await expect(supprimerAutreRetenue(b.id, r.id)).rejects.toThrow(NonTrouve);
  await majLigne(a.id, l.id, { piece: "Chambre" });
  expect((await lireDossier(a.id, d.id))?.lignes[0].piece).toBe("Chambre");
  await supprimerLigne(a.id, l.id);
  await supprimerAutreRetenue(a.id, r.id);
  const apres = await lireDossier(a.id, d.id);
  expect(apres?.lignes).toHaveLength(0);
  expect(apres?.autresRetenues).toHaveLength(0);
});

test("compteurs", async () => {
  const a = await creerAgenceTest(); const b = await creerAgenceTest();
  for (const statut of ["A_TRAITER", "A_TRAITER", "EN_COURS", "VALIDE", "VALIDE", "VALIDE"] as const)
    await creerDossier(a.id, { statut });
  await creerDossier(b.id, { statut: "VALIDE" });
  expect(await compteurs(a.id)).toEqual({ aTraiter: 2, enCours: 1, valides: 3 });
});

test("listerDossiers : recherche, statut, ordre", async () => {
  const a = await creerAgenceTest();
  const d1 = await creerDossier(a.id, { adresseLogement: "12 rue des Lilas", locataireNom: "Martin" });
  const d2 = await creerDossier(a.id, { adresseLogement: "3 avenue Foch", locataireNom: "DUPONT", statut: "VALIDE" });
  expect((await listerDossiers(a.id, {})).map((d) => d.id)).toEqual([d2.id, d1.id]);
  expect((await listerDossiers(a.id, { recherche: "lilas" })).map((d) => d.id)).toEqual([d1.id]);
  expect((await listerDossiers(a.id, { recherche: "dupont" })).map((d) => d.id)).toEqual([d2.id]);
  expect((await listerDossiers(a.id, { statut: "VALIDE" })).map((d) => d.id)).toEqual([d2.id]);
});

test("suppression en cascade", async () => {
  const a = await creerAgenceTest();
  const cat = await categorieTest();
  const d = await creerDossier(a.id, {});
  const doc = await prisma.document.create({
    data: { dossierId: d.id, type: "ENTREE", nomFichier: "e.pdf", cle: "k1", mime: "application/pdf", taille: 10 },
  });
  const photo = await prisma.photo.create({
    data: { dossierId: d.id, documentId: doc.id, cle: "p1", source: "EXTRAITE" },
  });
  const l = await ajouterLigne(a.id, d.id, ligneData(cat.id));
  await prisma.lignePhoto.create({ data: { ligneId: l.id, photoId: photo.id } });
  await ajouterAutreRetenue(a.id, d.id, { libelle: "Ménage", montantCentimes: 100 });
  await supprimerDossier(a.id, d.id);
  const where = { dossierId: d.id };
  expect(await prisma.document.count({ where })).toBe(0);
  expect(await prisma.photo.count({ where })).toBe(0);
  expect(await prisma.ligne.count({ where })).toBe(0);
  expect(await prisma.autreRetenue.count({ where })).toBe(0);
  expect(await prisma.lignePhoto.count({ where: { ligneId: l.id } })).toBe(0);
});

test("dossiersAnalysesDuMois", async () => {
  const a = await creerAgenceTest(); const b = await creerAgenceTest();
  const mk = async (id: string, t: string) => {
    const d = await creerDossier(id, {});
    await majDossier(id, d.id, { analyseTermineeLe: new Date(t) });
  };
  await mk(a.id, "2026-03-01T00:00:00Z");
  await mk(a.id, "2026-03-31T23:59:59Z");
  await mk(a.id, "2026-04-01T00:00:00Z");
  await mk(a.id, "2026-02-28T23:59:59Z");
  await creerDossier(a.id, {});
  await mk(b.id, "2026-03-15T00:00:00Z");
  expect(await dossiersAnalysesDuMois(a.id, new Date("2026-03-10T12:00:00Z"))).toBe(2);
});

describe("durcissement runtime", () => {
  test("agenceId / dossierId injectés sont ignorés", async () => {
    const a = await creerAgenceTest(); const b = await creerAgenceTest();
    const cat = await categorieTest();
    const d = await creerDossier(a.id, { agenceId: b.id } as never);
    expect(d.agenceId).toBe(a.id);
    await majDossier(a.id, d.id, { agenceId: b.id, locataireNom: "Z" } as never);
    expect(await lireDossier(b.id, d.id)).toBeNull();
    const autre = await creerDossier(b.id, {});
    const l = await ajouterLigne(a.id, d.id, { ...ligneData(cat.id), dossierId: autre.id } as never);
    expect(l.dossierId).toBe(d.id);
    await majLigne(a.id, l.id, { dossierId: autre.id, piece: "P" } as never);
    expect((await lireDossier(b.id, autre.id))?.lignes).toHaveLength(0);
    expect((await lireDossier(a.id, d.id))?.lignes[0].piece).toBe("P");
  });

  test("écritures imbriquées ignorées", async () => {
    const a = await creerAgenceTest(); const b = await creerAgenceTest();
    const db = await creerDossier(b.id, {});
    const d = await creerDossier(a.id, {});
    await majDossier(a.id, d.id, { lignes: { connect: [] }, documents: { connect: { id: "x" } } } as never);
    await creerDossier(a.id, { documents: { create: { type: "ENTREE" } } } as never);
    expect(await prisma.document.count({ where: { dossierId: db.id } })).toBe(0);
  });

  test("devisDocumentId doit appartenir au même dossier", async () => {
    const a = await creerAgenceTest(); const b = await creerAgenceTest();
    const cat = await categorieTest();
    const d = await creerDossier(a.id, {}); const db = await creerDossier(b.id, {});
    const mkDoc = (dossierId: string, cle: string) =>
      prisma.document.create({ data: { dossierId, type: "DEVIS", nomFichier: "d.pdf", cle, mime: "application/pdf", taille: 1 } });
    const docEtranger = await mkDoc(db.id, "kb");
    const docAutreDossier = await mkDoc((await creerDossier(a.id, {})).id, "ka2");
    const docOk = await mkDoc(d.id, "ka");
    await expect(ajouterLigne(a.id, d.id, { ...ligneData(cat.id), devisDocumentId: docEtranger.id })).rejects.toThrow(NonTrouve);
    const l = await ajouterLigne(a.id, d.id, { ...ligneData(cat.id), devisDocumentId: docOk.id });
    await expect(majLigne(a.id, l.id, { devisDocumentId: docEtranger.id })).rejects.toThrow(NonTrouve);
    await expect(majLigne(a.id, l.id, { devisDocumentId: docAutreDossier.id })).rejects.toThrow(NonTrouve);
  });
});
