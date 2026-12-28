import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import {
  ajouterLigneApi, choisirPhotosApi, importerPhotoApi, joindreDevisApi, patcherLigne, retirerPhotoApi,
  supprimerLigneApi,
} from "@/src/dossiers/api-lignes";
import {
  ajouterRetenueApi, basculerValidationApi, patcherDossier, supprimerDefinitivementApi, supprimerDossierApi, supprimerRetenueApi,
} from "@/src/dossiers/api-dossier";
import { stockage } from "@/src/stockage/stockage";
import { categorieTest, creerAgenceTest } from "./helpers";

let racine: string;
beforeAll(() => {
  racine = mkdtempSync(path.join(tmpdir(), "edl-lignes-"));
  process.env.STOCKAGE = "local";
  process.env.STOCKAGE_DIR = racine;
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

const json = (corps: unknown) =>
  new Request("http://x/api", { method: "POST", body: JSON.stringify(corps), headers: { "content-type": "application/json" } });
const fichier = (champ: string, data: Buffer, nom: string, type: string) => {
  const fd = new FormData();
  fd.append(champ, new File([new Uint8Array(data)], nom, { type }));
  return new Request("http://x/api", { method: "POST", body: fd });
};
const png = () => sharp({ create: { width: 300, height: 200, channels: 3, background: "#369" } }).png().toBuffer();
const pdf = () => Buffer.from("%PDF-1.4\n% devis de test\n");

async function monde() {
  const agence = await creerAgenceTest();
  const autre = await creerAgenceTest();
  const cat = await categorieTest();
  await prisma.categorieVetuste.upsert({
    where: { code: "DEFAUT" }, update: {}, create: { code: "DEFAUT", libelle: "Défaut", type: "LINEAIRE", dureeVieAns: 10 },
  });
  const dossier = await prisma.dossier.create({
    data: {
      agenceId: agence.id, statut: "EN_COURS", analyse: "TERMINEE", depotCentimes: 80000,
      dateEntree: new Date("2020-01-01T00:00:00Z"), dateSortie: new Date("2023-01-01T00:00:00Z"),
      champsAVerifier: ["dateEntree", "locataireNom"],
    },
  });
  const base = {
    dossierId: dossier.id, piece: "Salon", ordrePiece: 0, element: "Murs", etatEntree: "BE" as const,
    etatSortie: "ME" as const, travaux: "Peinture", domaine: "Peinture", categorieId: cat.id,
    quantite: 2, unite: "m²", prixUnitaireCentimes: 1000, origine: "BIBLIOTHEQUE" as const, pctLocataire: 60,
  };
  const l1 = await prisma.ligne.create({ data: { ...base, ordre: 0 } });
  const l2 = await prisma.ligne.create({ data: { ...base, ordre: 1, element: "Sol", pctLocataire: 25, pctModifie: true } });
  return { agence, autre, dossier, l1, l2, cat };
}

describe("PATCH ligne", () => {
  it("ligne d'une autre agence : 404, rien ne change", async () => {
    const { autre, l1 } = await monde();
    const rep = await patcherLigne(autre.id, l1.id, json({ prix: "12,50" }));
    expect(rep.status).toBe(404);
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).prixUnitaireCentimes).toBe(1000);
  });

  it("prix « 12,50 » : 1250 centimes, origine MODIFIE ; format « 1 250,00 € » accepté", async () => {
    const { agence, l1 } = await monde();
    const rep = await patcherLigne(agence.id, l1.id, json({ prix: "12,50" }));
    expect(rep.status).toBe(200);
    const { ligne } = await rep.json();
    expect(ligne.prixUnitaireCentimes).toBe(1250);
    expect(ligne.origine).toBe("MODIFIE");
    const rep2 = await patcherLigne(agence.id, l1.id, json({ prix: "1 250,00 €" }));
    expect((await rep2.json()).ligne.prixUnitaireCentimes).toBe(125000);
  });

  it("quantité modifiée : origine MODIFIE ; pourcentage modifié : pctModifie vrai", async () => {
    const { agence, l1 } = await monde();
    const q = await (await patcherLigne(agence.id, l1.id, json({ quantite: "3,5" }))).json();
    expect(q.ligne.quantite).toBe(3.5);
    expect(q.ligne.origine).toBe("MODIFIE");
    const p = await (await patcherLigne(agence.id, l1.id, json({ pct: "45,5" }))).json();
    expect(p.ligne.pctLocataire).toBe(45.5);
    expect(p.ligne.pctModifie).toBe(true);
  });

  it("saisies invalides, champs inconnus : 400 en français, valeur inchangée", async () => {
    const { agence, l1 } = await monde();
    for (const corps of [{ prix: "abc" }, { quantite: "0" }, { pct: "120" }, { pct: "-3" }, { etatSortie: "XX" }, { inconnu: 1 }, { prix: "1", agenceId: "x" }, {}]) {
      const rep = await patcherLigne(agence.id, l1.id, json(corps));
      expect(rep.status, JSON.stringify(corps)).toBe(400);
      expect(typeof (await rep.json()).erreur).toBe("string");
    }
    const l = await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } });
    expect([l.prixUnitaireCentimes, l.quantite, l.pctLocataire, l.etatSortie]).toEqual([1000, 2, 60, "ME"]);
  });

  it("passer sur devis puis saisir le montant ; revenir au prix", async () => {
    const { agence, l1 } = await monde();
    const a = (await (await patcherLigne(agence.id, l1.id, json({ surDevis: true }))).json()).ligne;
    expect([a.surDevis, a.origine, a.montantDevisCentimes]).toEqual([true, "SUR_DEVIS", null]);
    const b = (await (await patcherLigne(agence.id, l1.id, json({ montantDevis: "450" }))).json()).ligne;
    expect(b.montantDevisCentimes).toBe(45000);
    const c = (await (await patcherLigne(agence.id, l1.id, json({ surDevis: false }))).json()).ligne;
    expect([c.surDevis, c.origine, c.prixUnitaireCentimes]).toEqual([false, "MODIFIE", 1000]);
  });

  it("changer l'état d'entrée recalcule le pourcentage sauf s'il a été modifié à la main", async () => {
    const { agence, l1, l2 } = await monde();
    const a = (await (await patcherLigne(agence.id, l1.id, json({ etatEntree: "NF" }))).json()).ligne;
    expect(a.pctLocataire).toBe(77.78); // neuf, 3 ans, 10 ans de vie : 100 x (1 - 2/9)
    const b = (await (await patcherLigne(agence.id, l2.id, json({ etatEntree: "NF" }))).json()).ligne;
    expect(b.pctLocataire).toBe(25);
  });

  it("marquer comme vérifié", async () => {
    const { agence, l1 } = await monde();
    await prisma.ligne.update({ where: { id: l1.id }, data: { aVerifier: true } });
    expect((await (await patcherLigne(agence.id, l1.id, json({ aVerifier: false }))).json()).ligne.aVerifier).toBe(false);
  });
});

describe("ménage et détartrage : ajout et retrait d'éléments dans la même ligne", () => {
  it("ménage : ajoute un élément dans une pièce existante ou nouvelle, heures recalculées ; refus sur une ligne sans détail", async () => {
    const { agence, l1, l2 } = await monde();
    await prisma.ligne.update({
      where: { id: l1.id },
      data: { detailMenage: { pieces: [{ piece: "Salon", plafondMinutes: 35, elements: [{ texte: "sols (10 min)", minutes: 10, retire: false }] }] } },
    });
    let l = (await (await patcherLigne(agence.id, l1.id, json({ ajoutMenage: { piece: "Salon", texte: "crochets adhésifs", minutes: 10 } }))).json()).ligne;
    expect(l.quantite).toBeCloseTo(20 / 60, 4);
    expect(l.travaux).toContain("crochets adhésifs (10 min)");
    l = (await (await patcherLigne(agence.id, l1.id, json({ ajoutMenage: { piece: "Cuisine", texte: "four", minutes: 40 } }))).json()).ligne;
    expect(l.detailMenage.pieces.map((p: { piece: string }) => p.piece)).toEqual(["Salon", "Cuisine"]);
    expect(l.detailMenage.pieces[1].plafondMinutes).toBe(90);
    expect(l.quantite).toBeCloseTo(1, 4);
    expect((await patcherLigne(agence.id, l2.id, json({ ajoutMenage: { piece: "Salon", texte: "x", minutes: 5 } }))).status).toBe(400);
    expect((await patcherLigne(agence.id, l1.id, json({ ajoutMenage: { piece: "Salon", texte: "x", minutes: 0 } }))).status).toBe(400);
  });

  it("détartrage : retrait et ajout recalculent le forfait, son prix et les travaux ; prix saisi à la main conservé", async () => {
    const { agence, l1, cat } = await monde();
    const poste = (code: string, libelle: string, prix: number) =>
      prisma.poste.upsert({
        where: { code }, update: { prixCentimes: prix, libelle },
        create: { code, libelle, domaine: "Nettoyage", unite: "forfait", prixCentimes: prix, surDevisParDefaut: false, categorieId: cat.id },
      });
    const p1 = await poste("DETARTRAGE_FORFAIT_1_A_2_ELEMENTS", "Forfait 1 à 2", 2000);
    const p3 = await poste("DETARTRAGE_FORFAIT_3_A_7_ELEMENTS", "Forfait 3 à 7", 4000);
    await prisma.ligne.update({
      where: { id: l1.id },
      data: {
        posteId: p1.id, quantite: 1, prixUnitaireCentimes: 2000, origine: "BIBLIOTHEQUE",
        detailDetartrage: { elements: [{ piece: "Cuisine", texte: "évier", nombre: 1, retire: false }, { piece: "WC", texte: "cuvette", nombre: 1, retire: false }] },
      },
    });
    let l = (await (await patcherLigne(agence.id, l1.id, json({ ajoutDetartrage: { piece: "Cuisine", texte: "robinet", nombre: 1 } }))).json()).ligne;
    expect(l.detailDetartrage.elements.map((e: { texte: string }) => e.texte)).toEqual(["évier", "robinet", "cuvette"]);
    expect(l.prixUnitaireCentimes).toBe(4000);
    expect(l.travaux).toBe("Détartrage : 3 éléments entartrés (Forfait 3 à 7). Cuisine : évier ; Cuisine : robinet ; WC : cuvette");
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).posteId).toBe(p3.id);

    l = (await (await patcherLigne(agence.id, l1.id, json({ detartrage: { element: 2, retire: true } }))).json()).ligne;
    expect(l.prixUnitaireCentimes).toBe(2000);
    for (const element of [0, 1]) l = (await (await patcherLigne(agence.id, l1.id, json({ detartrage: { element, retire: true } }))).json()).ligne;
    expect(l.prixUnitaireCentimes).toBe(0);
    expect(l.travaux).toBe("Détartrage : aucun élément retenu.");

    await patcherLigne(agence.id, l1.id, json({ prix: "35" }));
    l = (await (await patcherLigne(agence.id, l1.id, json({ detartrage: { element: 0, retire: false } }))).json()).ligne;
    expect(l.prixUnitaireCentimes).toBe(3500);
    expect((await patcherLigne(agence.id, l1.id, json({ detartrage: { element: 9, retire: true } }))).status).toBe(400);
  });
});

describe("détartrage d'un dossier analysé avant le détail par élément", () => {
  it("le détail est reconstitué depuis le texte : affiché, puis enregistré au premier retrait", async () => {
    const { agence, l1 } = await monde();
    await prisma.ligne.update({
      where: { id: l1.id },
      data: { piece: "Détartrage", travaux: "Détartrage : 2 éléments entartrés (Forfait 1 à 2). Cuisine : évier ; WC : cuvette" },
    });
    const l = (await (await patcherLigne(agence.id, l1.id, json({ detartrage: { element: 1, retire: true } }))).json()).ligne;
    expect(l.detailDetartrage.elements).toHaveLength(2);
    expect(l.detailDetartrage.elements[1].retire).toBe(true);
    expect(l.travaux).toContain("1 élément entartré");
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).detailDetartrage).not.toBeNull();
  });
});

describe("lignes : ajout et suppression", () => {
  it("ajoute une ligne dans une pièce existante ou nouvelle, à la suite", async () => {
    const { agence, autre, dossier } = await monde();
    expect((await ajouterLigneApi(autre.id, dossier.id, json({ piece: "Salon" }))).status).toBe(404);
    const a = (await (await ajouterLigneApi(agence.id, dossier.id, json({ piece: "Salon" }))).json()).ligne;
    expect([a.piece, a.ordrePiece, a.ordre]).toEqual(["Salon", 0, 2]);
    expect(a.pctLocataire).not.toBeNull();
    const b = (await (await ajouterLigneApi(agence.id, dossier.id, json({ piece: "Cave" }))).json()).ligne;
    expect([b.piece, b.ordrePiece, b.ordre]).toEqual(["Cave", 1, 0]);
    expect((await ajouterLigneApi(agence.id, dossier.id, json({ piece: "  " }))).status).toBe(400);
  });

  it("supprime une ligne (404 hors agence) et son devis", async () => {
    const { agence, autre, dossier, l1 } = await monde();
    await patcherLigne(agence.id, l1.id, json({ surDevis: true }));
    await joindreDevisApi(agence.id, l1.id, fichier("fichier", pdf(), "d.pdf", "application/pdf"));
    const doc = await prisma.document.findFirstOrThrow({ where: { dossierId: dossier.id, type: "DEVIS" } });
    expect((await supprimerLigneApi(autre.id, l1.id)).status).toBe(404);
    expect((await supprimerLigneApi(agence.id, l1.id)).status).toBe(200);
    expect(await prisma.ligne.count({ where: { id: l1.id } })).toBe(0);
    expect(await prisma.document.count({ where: { id: doc.id } })).toBe(0);
    expect(existsSync(path.join(racine, doc.cle))).toBe(false);
  });
});

describe("en-tête du dossier", () => {
  it("changer dateEntree recalcule le pourcentage des lignes non modifiées à la main", async () => {
    const { agence, autre, dossier, l1, l2 } = await monde();
    expect((await patcherDossier(autre.id, dossier.id, json({ dateEntree: "2018-01-01" }))).status).toBe(404);
    const rep = await patcherDossier(agence.id, dossier.id, json({ dateEntree: "2018-01-01" }));
    expect(rep.status).toBe(200);
    const corps = await rep.json();
    expect(corps.dossier.dateEntree).toBe("2018-01-01");
    expect(corps.dossier.champsAVerifier).toEqual(["locataireNom"]); // le champ corrigé n'est plus « à vérifier »
    expect(corps.lignes.map((l: { id: string }) => l.id)).toEqual([l1.id]);
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).pctLocataire).toBe(40);
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l2.id } })).pctLocataire).toBe(25);
  });

  it("dates inversées ou manquantes : pourcentages conservés", async () => {
    const { agence, dossier, l1 } = await monde();
    expect((await patcherDossier(agence.id, dossier.id, json({ dateSortie: "2019-01-01" }))).status).toBe(200);
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).pctLocataire).toBe(60);
    expect((await patcherDossier(agence.id, dossier.id, json({ dateEntree: null }))).status).toBe(200);
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).pctLocataire).toBe(60);
  });

  it("textes, dépôt français, refus des saisies invalides", async () => {
    const { agence, dossier } = await monde();
    const ok = await (await patcherDossier(agence.id, dossier.id, json({ adresseLogement: " 3 rue X ", depot: "1 250,00 €", nouvelleAdresse: null }))).json();
    expect([ok.dossier.adresseLogement, ok.dossier.depotCentimes, ok.dossier.nouvelleAdresse]).toEqual(["3 rue X", 125000, null]);
    for (const corps of [{ dateEntree: "31/12/2020" }, { dateEntree: "2020-02-31" }, { depot: "abc" }, { statut: "VALIDE" }, {}]) {
      expect((await patcherDossier(agence.id, dossier.id, json(corps))).status, JSON.stringify(corps)).toBe(400);
    }
  });
});

describe("photos d'une ligne", () => {
  it("import : JPEG ré-encodé, stocké, lié ; refus d'un PDF ou d'une extension trompeuse", async () => {
    const { agence, autre, dossier, l1 } = await monde();
    expect((await importerPhotoApi(autre.id, l1.id, fichier("fichier", await png(), "p.png", "image/png"))).status).toBe(404);
    const rep = await importerPhotoApi(agence.id, l1.id, fichier("fichier", await png(), "p.png", "image/png"));
    expect(rep.status).toBe(200);
    const { ligne } = await rep.json();
    expect(ligne.photos).toHaveLength(1);
    const photo = await prisma.photo.findUniqueOrThrow({ where: { id: ligne.photos[0].id } });
    expect([photo.source, photo.dossierId, photo.documentId]).toEqual(["IMPORTEE", dossier.id, null]);
    expect(photo.cle.startsWith(`agences/${agence.id}/dossiers/${dossier.id}/`)).toBe(true);
    expect((await sharp(await stockage().lire(photo.cle)).metadata()).format).toBe("jpeg");
    const pasUneImage = await importerPhotoApi(agence.id, l1.id, fichier("fichier", pdf(), "p.png", "image/png"));
    expect(pasUneImage.status).toBe(400);
    expect(await prisma.photo.count({ where: { dossierId: dossier.id } })).toBe(1);
  });

  it("choisir parmi les photos du dossier ; photo d'un autre dossier refusée", async () => {
    const { agence, dossier, l1, l2 } = await monde();
    const doc = await prisma.document.create({ data: { dossierId: dossier.id, type: "ENTREE", nomFichier: "e.pdf", cle: "k", mime: "application/pdf", taille: 1 } });
    const p1 = await prisma.photo.create({ data: { dossierId: dossier.id, documentId: doc.id, cle: "c1", source: "EXTRAITE", page: 1 } });
    const p2 = await prisma.photo.create({ data: { dossierId: dossier.id, cle: "c2", source: "EXTRAITE", page: 2 } });
    const ailleurs = await prisma.dossier.create({ data: { agenceId: agence.id } });
    const etrangere = await prisma.photo.create({ data: { dossierId: ailleurs.id, cle: "c3", source: "EXTRAITE" } });

    const rep = await choisirPhotosApi(agence.id, l1.id, new Request("http://x", { method: "PUT", body: JSON.stringify({ photoIds: [p1.id, p2.id] }), headers: { "content-type": "application/json" } }));
    const { ligne } = await rep.json();
    expect(ligne.photos.map((p: { id: string; role: string }) => [p.id, p.role]).sort()).toEqual([[p1.id, "ENTREE"], [p2.id, "SORTIE"]].sort());
    const put = (ids: string[]) => choisirPhotosApi(agence.id, l2.id, new Request("http://x", { method: "PUT", body: JSON.stringify({ photoIds: ids }), headers: { "content-type": "application/json" } }));
    expect((await put([p1.id, etrangere.id])).status).toBe(404);
    expect(await prisma.lignePhoto.count({ where: { ligneId: l2.id } })).toBe(0);
    expect((await put([p1.id])).status).toBe(200); // une photo peut servir à plusieurs lignes
    const vide = await choisirPhotosApi(agence.id, l1.id, new Request("http://x", { method: "PUT", body: JSON.stringify({ photoIds: [] }), headers: { "content-type": "application/json" } }));
    expect((await vide.json()).ligne.photos).toEqual([]);
    expect(await prisma.photo.count({ where: { id: { in: [p1.id, p2.id] } } })).toBe(2); // extraites : conservées
  });

  it("retrait : photo importée supprimée (ligne + fichier) si plus liée ailleurs, extraite conservée", async () => {
    const { agence, autre, dossier, l1, l2 } = await monde();
    const { ligne } = await (await importerPhotoApi(agence.id, l1.id, fichier("fichier", await png(), "p.png", "image/png"))).json();
    const id = ligne.photos[0].id;
    const photo = await prisma.photo.findUniqueOrThrow({ where: { id } });
    await prisma.lignePhoto.create({ data: { ligneId: l2.id, photoId: id } });
    const retirer = (a: string, l: string, p: string) => retirerPhotoApi(a, l, new Request(`http://x/api?photoId=${p}`, { method: "DELETE" }));
    expect((await retirer(autre.id, l1.id, id)).status).toBe(404);
    expect((await retirer(agence.id, l1.id, id)).status).toBe(200);
    expect(await prisma.photo.count({ where: { id } })).toBe(1); // encore liée à l2
    expect(existsSync(path.join(racine, photo.cle))).toBe(true);
    expect(existsSync(path.join(racine, `${photo.cle}.mini.jpg`))).toBe(true); // miniature créée à l'import
    expect((await retirer(agence.id, l2.id, id)).status).toBe(200);
    expect(await prisma.photo.count({ where: { id } })).toBe(0);
    expect(existsSync(path.join(racine, photo.cle))).toBe(false);
    expect(existsSync(path.join(racine, `${photo.cle}.mini.jpg`))).toBe(false);
    expect((await retirer(agence.id, l2.id, id)).status).toBe(404); // déjà retirée

    const extraite = await prisma.photo.create({ data: { dossierId: dossier.id, cle: "x", source: "EXTRAITE" } });
    await prisma.lignePhoto.create({ data: { ligneId: l1.id, photoId: extraite.id } });
    expect((await retirer(agence.id, l1.id, extraite.id)).status).toBe(200);
    expect(await prisma.photo.count({ where: { id: extraite.id } })).toBe(1);
  });
});

describe("devis", () => {
  it("joint un PDF, le remplace (ancien document et fichier supprimés), refuse un autre type", async () => {
    const { agence, autre, dossier, l1 } = await monde();
    expect((await joindreDevisApi(autre.id, l1.id, fichier("fichier", pdf(), "d.pdf", "application/pdf"))).status).toBe(404);
    const a = (await (await joindreDevisApi(agence.id, l1.id, fichier("fichier", pdf(), "devis-1.pdf", "application/pdf"))).json()).ligne;
    expect(a.devisNom).toBe("devis-1.pdf");
    const doc1 = await prisma.document.findUniqueOrThrow({ where: { id: a.devisDocumentId } });
    expect([doc1.type, doc1.dossierId, doc1.mime]).toEqual(["DEVIS", dossier.id, "application/pdf"]);
    expect(existsSync(path.join(racine, doc1.cle))).toBe(true);

    const b = (await (await joindreDevisApi(agence.id, l1.id, fichier("fichier", pdf(), "devis-2.pdf", "application/pdf"))).json()).ligne;
    expect(b.devisDocumentId).not.toBe(a.devisDocumentId);
    expect(await prisma.document.count({ where: { id: doc1.id } })).toBe(0);
    expect(existsSync(path.join(racine, doc1.cle))).toBe(false);

    const refus = await joindreDevisApi(agence.id, l1.id, fichier("fichier", await png(), "d.pdf", "application/pdf"));
    expect(refus.status).toBe(400);
    expect((await prisma.ligne.findUniqueOrThrow({ where: { id: l1.id } })).devisDocumentId).toBe(b.devisDocumentId);
  });
});

describe("autres retenues, validation, suppression", () => {
  it("ajoute et supprime une retenue (montant français), isolation, refus des saisies invalides", async () => {
    const { agence, autre, dossier } = await monde();
    expect((await ajouterRetenueApi(autre.id, dossier.id, json({ libelle: "Loyer", montant: "300" }))).status).toBe(404);
    for (const corps of [{ libelle: "", montant: "3" }, { libelle: "x", montant: "abc" }, { libelle: "x", montant: "0" }, { libelle: "x" }, { libelle: "x", montant: "1", z: 1 }]) {
      expect((await ajouterRetenueApi(agence.id, dossier.id, json(corps))).status, JSON.stringify(corps)).toBe(400);
    }
    const { retenue } = await (await ajouterRetenueApi(agence.id, dossier.id, json({ libelle: "Loyer impayé", montant: "300,50" }))).json();
    expect([retenue.libelle, retenue.montantCentimes]).toEqual(["Loyer impayé", 30050]);
    const suppr = (a: string) => supprimerRetenueApi(a, dossier.id, new Request(`http://x/api?retenueId=${retenue.id}`, { method: "DELETE" }));
    expect((await suppr(autre.id)).status).toBe(404);
    expect((await suppr(agence.id)).status).toBe(200);
    expect(await prisma.autreRetenue.count({ where: { dossierId: dossier.id } })).toBe(0);
  });

  it("bascule la validation (et reste modifiable)", async () => {
    const { agence, autre, dossier, l1 } = await monde();
    expect((await basculerValidationApi(autre.id, dossier.id)).status).toBe(404);
    expect((await (await basculerValidationApi(agence.id, dossier.id)).json()).statut).toBe("VALIDE");
    expect((await patcherLigne(agence.id, l1.id, json({ prix: "9" }))).status).toBe(200);
    expect((await (await basculerValidationApi(agence.id, dossier.id)).json()).statut).toBe("EN_COURS");
  });

  it("supprime le dossier et tous ses fichiers (documents, photos, devis)", async () => {
    const { agence, autre, dossier, l1 } = await monde();
    await importerPhotoApi(agence.id, l1.id, fichier("fichier", await png(), "p.png", "image/png"));
    await joindreDevisApi(agence.id, l1.id, fichier("fichier", pdf(), "d.pdf", "application/pdf"));
    const doc = await prisma.document.create({ data: { dossierId: dossier.id, type: "SORTIE", nomFichier: "s.pdf", cle: `agences/${agence.id}/dossiers/${dossier.id}/s.pdf`, mime: "application/pdf", taille: 5 } });
    await stockage().ecrire(doc.cle, pdf(), "application/pdf");
    const cles = [doc.cle, ...(await prisma.photo.findMany({ where: { dossierId: dossier.id } })).flatMap((p) => [p.cle, `${p.cle}.mini.jpg`]), ...(await prisma.document.findMany({ where: { dossierId: dossier.id, type: "DEVIS" } })).map((d) => d.cle)];
    expect(cles).toHaveLength(4);
    expect((await supprimerDossierApi(autre.id, dossier.id)).status).toBe(404);
    expect(await prisma.dossier.count({ where: { id: dossier.id } })).toBe(1);
    expect((await supprimerDefinitivementApi(agence.id, dossier.id)).status).toBe(404); // pas encore dans la corbeille
    expect((await supprimerDossierApi(agence.id, dossier.id)).status).toBe(200); // corbeille : rien n'est effacé
    expect(await prisma.dossier.count({ where: { id: dossier.id } })).toBe(1);
    for (const c of cles) expect(existsSync(path.join(racine, c)), c).toBe(true);
    expect((await supprimerDefinitivementApi(autre.id, dossier.id)).status).toBe(404);
    expect((await supprimerDefinitivementApi(agence.id, dossier.id)).status).toBe(200);
    expect(await prisma.dossier.count({ where: { id: dossier.id } })).toBe(0);
    for (const c of cles) expect(existsSync(path.join(racine, c)), c).toBe(false);
  });
});
