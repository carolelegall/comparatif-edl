import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/src/db";
import { consommationAgence, consommationToutes } from "@/src/consommation/stats";
import { DELAI_ANALYSE_PERIMEE_MS } from "@/src/domain/statuts";
import { supprimerDossierComplet } from "@/src/dossiers/pieces-jointes";
import { ErreurIA, FauxClientIA } from "@/src/ia/client";
import type { EdlExtrait } from "@/src/ia/schemas";
import { analyserDossier } from "@/src/taches/analyser-dossier";
import { demarrerAnalyse } from "@/src/taches/demarrer";
import { cleFichier, stockage } from "@/src/stockage/stockage";
import { creerAgenceTest } from "./helpers";

const fixture = (n: string) => readFileSync(path.join(import.meta.dirname, "../fixtures", n));

let racine: string;
beforeAll(async () => {
  racine = mkdtempSync(path.join(tmpdir(), "edl-analyse-"));
  process.env.STOCKAGE = "local";
  process.env.STOCKAGE_DIR = racine;
  const cat = (code: string, type: "LINEAIRE" | "SANS_VETUSTE", dureeVieAns: number | null) =>
    prisma.categorieVetuste.upsert({ where: { code }, update: {}, create: { code, libelle: code, type, dureeVieAns } });
  await cat("SANS", "SANS_VETUSTE", null);
  await cat("DEFAUT", "LINEAIRE", 10);
  const revetement = await cat("REVETEMENT", "LINEAIRE", 9);
  await cat("L10", "LINEAIRE", 10);
  await prisma.poste.upsert({
    where: { code: "REBOUCHAGE_TROU" },
    update: {},
    create: { code: "REBOUCHAGE_TROU", libelle: "Rebouchage", domaine: "Peinture", unite: "u", prixCentimes: 500, surDevisParDefaut: false, categorieId: revetement.id },
  });
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

async function ajouterDoc(agenceId: string, dossierId: string, type: "ENTREE" | "SORTIE", data: Buffer, mime: string, nom = "edl.pdf") {
  const cle = cleFichier(agenceId, dossierId, randomUUID(), mime === "application/pdf" ? "pdf" : "jpg");
  await stockage().ecrire(cle, data, mime);
  return prisma.document.create({ data: { dossierId, type, nomFichier: nom, cle, mime, taille: data.length } });
}

async function dossierPret() {
  const agence = await creerAgenceTest();
  const dossier = await prisma.dossier.create({ data: { agenceId: agence.id } });
  await ajouterDoc(agence.id, dossier.id, "ENTREE", fixture("edl-entree.pdf"), "application/pdf");
  await ajouterDoc(agence.id, dossier.id, "SORTIE", fixture("edl-sortie.pdf"), "application/pdf");
  return { agence, dossier };
}

describe("analyserDossier", () => {
  it("analyse complète : lignes, photos rattachées, champs remplis, statut A_TRAITER", async () => {
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA());

    const d = await prisma.dossier.findUniqueOrThrow({
      where: { id: dossier.id },
      include: { lignes: { include: { photos: { include: { photo: true } } } }, photos: true },
    });
    expect(d.analyse).toBe("TERMINEE");
    expect(d.statut).toBe("A_TRAITER");
    expect(d.erreurAnalyse).toBeNull();
    expect(d.analyseTermineeLe).toBeInstanceOf(Date);
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: d.agenceId } })).analysesReussies).toBe(1); // compte pour l'essai
    expect(d.nouvelleAdresse).toBe("8 rue des Mimosas, 44000 Nantes");
    expect(d.adresseLogement).toBe("12 rue des Lilas, 44000 Nantes");
    expect(d.locataireNom).toBe("M. Jean Durand");
    expect(d.dateEntree?.toISOString()).toBe("2021-12-01T00:00:00.000Z");
    expect(d.dateSortie?.toISOString()).toBe("2024-12-01T00:00:00.000Z");
    expect(d.depotCentimes).toBe(80000);
    expect(d.champsAVerifier).toEqual(expect.arrayContaining(["nouvelleAdresse", "dateEntree"]));
    expect(d.resultatIA).toMatchObject({ horsTableau: expect.any(Array), entree: { logiciel: "ImmoSoft" }, sortie: { logiciel: "EDL+" } });

    // 3 photos d'entrée + 6 de sortie, JPEG, refs E1..E3 / S1..S6
    expect(d.photos.map((p) => p.refIA).sort()).toEqual(["E1", "E2", "E3", "S1", "S2", "S3", "S4", "S5", "S6"]);
    for (const p of d.photos) {
      expect(p.source).toBe("EXTRAITE");
      expect(p.documentId).not.toBeNull();
      expect(p.page).not.toBeNull();
      expect((await sharp(await stockage().lire(p.cle)).metadata()).format).toBe("jpeg");
    }

    expect(d.lignes).toHaveLength(5); // 7 constats - usure normale - sécurité
    const rebouchage = d.lignes.find((l) => l.element === "Murs")!;
    expect(rebouchage.photos.map((lp) => lp.photo.refIA).sort()).toEqual(["S1", "S2"]);
    expect(rebouchage.prixUnitaireCentimes).toBe(500);
  });

  it("consommation d'IA : chaque appel réussi est enregistré pour l'agence et le dossier, avec son coût ; totaux par mois", async () => {
    const { agence, dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA());
    const appels = await prisma.consommationIA.findMany({ where: { dossierId: dossier.id }, orderBy: { creeLe: "asc" } });
    expect(appels.map((a) => a.etape)).toEqual(["EXTRACTION", "EXTRACTION", "COMPARAISON"]);
    expect(appels.every((a) => a.agenceId === agence.id && a.modele === "claude-opus-5-5")).toBe(true);
    expect(new Set(appels.map((a) => a.analyseLe.toISOString())).size).toBe(1);
    // 2 lectures (60 000 × 4 + 10 000 × 20 = 440 000) + comparaison (20 000 × 4 + 8 000 × 20 = 240 000)
    expect(appels.reduce((t, a) => t + a.coutMicroUsd, 0)).toBe(1_120_000);

    const mois = await consommationAgence(agence.id);
    expect(mois).toHaveLength(1);
    expect(mois[0]).toMatchObject({ analyses: 1, appels: 3 });
    expect(mois[0].coutUsd).toBeCloseTo(1.12, 6);
    // Dossier supprimé : la dépense reste comptée.
    await prisma.dossier.delete({ where: { id: dossier.id } });
    expect((await consommationAgence(agence.id))[0].coutUsd).toBeCloseTo(1.12, 6);
    expect((await consommationToutes(new Date(Date.now() - 86_400_000))).some((x) => x.mois[0].appels === 3)).toBe(true);
  });

  it("entrée et sortie déposées à l'envers : arrêt avant la comparaison, message clair, sans nouvelle tentative", async () => {
    const { dossier } = await dossierPret();
    const fixtures = path.join(path.dirname(new URL(import.meta.url).pathname), "../fixtures/ia");
    const lire = (f: string) => JSON.parse(readFileSync(path.join(fixtures, f), "utf8"));
    let comparaisons = 0;
    const ia = new FauxClientIA({
      extraireEdl: async (e) => lire(e.role === "ENTREE" ? "edl-sortie.json" : "edl-entree.json"),
      comparer: async () => { comparaisons++; return lire("comparaison.json"); },
    });
    const r = await analyserDossier(dossier.id, ia);
    expect(r.reessayer).toBe(false);
    expect(comparaisons).toBe(0);
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.analyse).toBe("ECHEC");
    expect(d.erreurAnalyse).toMatch(/^L'état des lieux d'entrée et celui de sortie semblent inversés : le document déposé en entrée est daté du 01\/12\/2024/);
  });

  it("étapes de progression enregistrées avant chaque phase puis effacées (succès et échec)", async () => {
    const { dossier } = await dossierPret();
    const etape = async () => (await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyseEtape;
    const vues: (string | null)[] = [];
    const ia = new FauxClientIA({
      extraireEdl: async (e) => (vues.push(await etape()), fixtureIA(e.role)),
      comparer: async () => (vues.push(await etape()), JSON.parse(readFileSync(path.join(import.meta.dirname, "../fixtures/ia/comparaison.json"), "utf8"))),
    });
    await analyserDossier(dossier.id, ia);
    expect(vues).toEqual(["LECTURE_ENTREE", "LECTURE_SORTIE", "COMPARAISON"]);
    expect(await etape()).toBeNull();

    const { dossier: d2 } = await dossierPret();
    await analyserDossier(d2.id, new FauxClientIA({ comparer: async () => { throw new ErreurIA("TECHNIQUE", "x"); } }));
    const echec = await prisma.dossier.findUniqueOrThrow({ where: { id: d2.id } });
    expect(echec.analyse).toBe("ECHEC");
    expect(echec.analyseEtape).toBeNull();
  });

  it("étapes en mode parallèle (client sans état par appel)", async () => {
    const { dossier } = await dossierPret();
    let vue: string | null = null;
    const ia = new FauxClientIA({
      comparer: async () => {
        vue = (await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyseEtape;
        return JSON.parse(readFileSync(path.join(import.meta.dirname, "../fixtures/ia/comparaison.json"), "utf8"));
      },
    });
    Object.assign(ia, { refsRetireesDernierAppel: undefined });
    await analyserDossier(dossier.id, ia);
    expect(vue).toBe("COMPARAISON");
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyse).toBe("TERMINEE");
  });

  it("TECHNIQUE avec nouvelle tentative à venir : pas d'ECHEC (retour en attente) ; dernière tentative : ECHEC", async () => {
    const { dossier } = await dossierPret();
    const tech = () => new FauxClientIA({ erreur: new ErreurIA("TECHNIQUE", "x") });
    const r1 = await analyserDossier(dossier.id, tech(), { derniereTentative: false });
    expect(r1.reessayer).toBe(true);
    const d1 = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d1.analyse).toBe("EN_ATTENTE");
    expect(d1.erreurAnalyse).toBeNull();
    expect(d1.analyseDebutLe).toBeNull();
    expect(d1.analyseDemandeeLe).toBeInstanceOf(Date);

    const r2 = await analyserDossier(dossier.id, tech(), { derniereTentative: true });
    expect(r2.reessayer).toBe(true);
    const d2 = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d2.analyse).toBe("ECHEC");
    expect(d2.erreurAnalyse).toMatch(/indisponible/);

    // Une erreur non technique est définitive même s'il reste des tentatives.
    const { dossier: d3 } = await dossierPret();
    await analyserDossier(d3.id, new FauxClientIA({ erreur: new ErreurIA("ILLISIBLE", "x") }), { derniereTentative: false });
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: d3.id } })).analyse).toBe("ECHEC");
  });

  it("échec de la mise en file : le dossier passe en ECHEC relançable, sans toucher une analyse démarrée", async () => {
    const agence = await creerAgenceTest();
    const d = await prisma.dossier.create({ data: { agenceId: agence.id, analyseDemandeeLe: new Date() } });
    await expect(demarrerAnalyse(d.id, async () => { throw new Error("pg-boss indisponible"); })).rejects.toThrow("pg-boss");
    const apres = await prisma.dossier.findUniqueOrThrow({ where: { id: d.id } });
    expect(apres.analyse).toBe("ECHEC");
    expect(apres.erreurAnalyse).toBe("L'analyse n'a pas pu démarrer. Relancez-la.");

    const demarre = await prisma.dossier.create({ data: { agenceId: agence.id, analyse: "EN_COURS", analyseDebutLe: new Date() } });
    await expect(demarrerAnalyse(demarre.id, async () => { throw new Error("x"); })).rejects.toThrow();
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: demarre.id } })).analyse).toBe("EN_COURS");
  });

  it("erreur ILLISIBLE : ECHEC et message lisible, statut inchangé", async () => {
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA({ erreur: new ErreurIA("ILLISIBLE", "x") }));
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.analyse).toBe("ECHEC");
    expect(d.statut).toBe("A_TRAITER");
    expect(d.erreurAnalyse).toBe("Le document n'a pas pu être lu. Vérifiez qu'il s'agit bien d'un état des lieux lisible.");
  });

  it("erreur TECHNIQUE et erreur inconnue : message d'indisponibilité", async () => {
    const msg = "Le service d'analyse est momentanément indisponible. Réessayez.";
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA({ erreur: new ErreurIA("TECHNIQUE", "x") }));
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).erreurAnalyse).toBe(msg);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await prisma.dossier.update({ where: { id: dossier.id }, data: { analyse: "EN_ATTENTE" } }); // relance
    await analyserDossier(dossier.id, new FauxClientIA({ erreur: new Error("boom") }));
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).erreurAnalyse).toBe(msg);
  });

  it("TROP_VOLUMINEUX : message de l'erreur", async () => {
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA({ erreur: new ErreurIA("TROP_VOLUMINEUX", "Trop gros.") }));
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.analyse).toBe("ECHEC");
    expect(d.erreurAnalyse).toBe("Trop gros.");
  });

  it("relance après échec puis après succès : pas de doublons, anciens fichiers supprimés", async () => {
    const { dossier } = await dossierPret();
    const relancer = () => prisma.dossier.update({ where: { id: dossier.id }, data: { analyse: "EN_ATTENTE", analyseDemandeeLe: new Date() } });
    await analyserDossier(dossier.id, new FauxClientIA({ erreur: new ErreurIA("ILLISIBLE", "x") }));
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyse).toBe("ECHEC");
    await relancer(); // ce que fait la route « relancer »
    await analyserDossier(dossier.id, new FauxClientIA());
    const anciennes = await prisma.photo.findMany({ where: { dossierId: dossier.id } });
    await relancer();
    await analyserDossier(dossier.id, new FauxClientIA());
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: true, photos: true } });
    expect(d.analyse).toBe("TERMINEE");
    expect(d.erreurAnalyse).toBeNull();
    expect(d.lignes).toHaveLength(5);
    expect(d.photos).toHaveLength(9);
    for (const p of anciennes) expect(existsSync(path.join(racine, p.cle))).toBe(false);
    for (const p of d.photos) expect(existsSync(path.join(racine, p.cle))).toBe(true);
  });

  it("réclamation : un dossier TERMINEE n'est jamais ré-analysé (ni IA, ni lignes, ni statut touchés)", async () => {
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA());
    const ligne = await prisma.ligne.findFirstOrThrow({ where: { dossierId: dossier.id } });
    await prisma.ligne.update({ where: { id: ligne.id }, data: { travaux: "modifié par l'agence" } });
    await prisma.dossier.update({ where: { id: dossier.id }, data: { statut: "EN_COURS" } });
    const avant = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: { orderBy: { id: "asc" } } } });
    const appels: string[] = [];
    const ia = new FauxClientIA({
      extraireEdl: async () => { appels.push("extraire"); throw new Error("ne doit pas être appelé"); },
      comparer: async () => { appels.push("comparer"); throw new Error("ne doit pas être appelé"); },
    });

    // Tentative tardive de la file (tâche expirée puis relancée) : sans effet, sans demande de nouvelle tentative.
    expect(await analyserDossier(dossier.id, ia, { derniereTentative: false })).toEqual({ reessayer: false });

    const apres = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: { orderBy: { id: "asc" } } } });
    expect(appels).toEqual([]);
    expect(apres.analyse).toBe("TERMINEE");
    expect(apres.statut).toBe("EN_COURS");
    expect(apres.analyseDebutLe).toEqual(avant.analyseDebutLe);
    expect(apres.lignes).toEqual(avant.lignes);
    expect(apres.lignes.find((l) => l.id === ligne.id)?.travaux).toBe("modifié par l'agence");
  });

  it("réclamation : ECHEC n'est pas repris sans relance ; EN_COURS récent non plus, EN_COURS périmé oui", async () => {
    const { dossier } = await dossierPret();
    const ia = new FauxClientIA({ extraireEdl: async () => { throw new Error("ne doit pas être appelé"); } });
    await prisma.dossier.update({ where: { id: dossier.id }, data: { analyse: "ECHEC", erreurAnalyse: "x" } });
    expect(await analyserDossier(dossier.id, ia)).toEqual({ reessayer: false });
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyse).toBe("ECHEC");

    await prisma.dossier.update({ where: { id: dossier.id }, data: { analyse: "EN_COURS", analyseDebutLe: new Date(Date.now() - 60_000) } });
    expect(await analyserDossier(dossier.id, ia)).toEqual({ reessayer: false });
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyse).toBe("EN_COURS");

    await prisma.dossier.update({ where: { id: dossier.id }, data: { analyseDebutLe: new Date(Date.now() - DELAI_ANALYSE_PERIMEE_MS - 1000) } });
    await analyserDossier(dossier.id, new FauxClientIA());
    expect((await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } })).analyse).toBe("TERMINEE");
  });

  it("dossier supprimé pendant l'analyse : pas d'erreur, pas de relance, aucun fichier orphelin", async () => {
    const { agence, dossier } = await dossierPret();
    const ia = new FauxClientIA({
      comparer: async () => {
        await supprimerDossierComplet(agence.id, dossier.id); // l'agence supprime pendant la comparaison
        return JSON.parse(readFileSync(path.join(import.meta.dirname, "../fixtures/ia/comparaison.json"), "utf8"));
      },
    });
    const dossiersFichiers = () => {
      const dir = path.join(racine, agence.id, dossier.id);
      return existsSync(dir) ? readdirSync(dir) : [];
    };
    expect(await analyserDossier(dossier.id, ia, { derniereTentative: false })).toEqual({ reessayer: false });
    expect(await prisma.dossier.findUnique({ where: { id: dossier.id } })).toBeNull();
    expect(await prisma.ligne.count({ where: { dossierId: dossier.id } })).toBe(0);
    expect(await prisma.photo.count({ where: { dossierId: dossier.id } })).toBe(0);
    expect(dossiersFichiers()).toEqual([]);
  });

  it("signal annulé : l'appel IA est interrompu, la tâche repasse en attente (non définitive) ou échoue (dernière tentative)", async () => {
    const lancer = async (derniereTentative: boolean) => {
      const { dossier } = await dossierPret();
      const ctrl = new AbortController();
      let signalVu: AbortSignal | undefined;
      const ia = new FauxClientIA({
        extraireEdl: (_e, o) =>
          new Promise((_ok, ko) => {
            signalVu = o?.signal;
            o?.signal?.addEventListener("abort", () => ko(new ErreurIA("TECHNIQUE", "annulé")));
            setTimeout(() => ctrl.abort(), 20); // la file expire la tâche
          }),
      });
      const r = await analyserDossier(dossier.id, ia, { derniereTentative, signal: ctrl.signal });
      const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
      return { r, d, signalVu };
    };
    const premiere = await lancer(false);
    expect(premiere.signalVu).toBeDefined();
    expect(premiere.signalVu?.aborted).toBe(true);
    expect(premiere.r.reessayer).toBe(true);
    expect(premiere.d.analyse).toBe("EN_ATTENTE");
    const derniere = await lancer(true);
    expect(derniere.d.analyse).toBe("ECHEC");
  });

  it("date d'entrée dans les lieux après la sortie (documents datés dans le bon ordre) : avertissement, durée non calculée", async () => {
    const { dossier } = await dossierPret();
    const ia = new FauxClientIA({
      extraireEdl: async (e) => {
        const base = JSON.parse(readFileSync(path.join(import.meta.dirname, `../fixtures/ia/edl-${e.role === "SORTIE" ? "sortie" : "entree"}.json`), "utf8")) as EdlExtrait;
        return e.role === "SORTIE"
          ? { ...base, dateEtatDesLieux: "2020-01-01" }
          : { ...base, dateEtatDesLieux: null, dateEntreeDansLesLieux: "2024-12-01" };
      },
    });
    await analyserDossier(dossier.id, ia);
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.analyse).toBe("TERMINEE");
    expect(d.avertissements).toContain("Les dates semblent inversées : vérifiez que les documents sont dans les bonnes zones");
    // Durée inconnue : pas de vétusté calculable pour les catégories linéaires (les lignes sans vétusté restent à 100 %).
    const lignes = await prisma.ligne.findMany({ where: { dossierId: dossier.id }, include: { categorie: true } });
    const lineaires = lignes.filter((l) => l.categorie.type === "LINEAIRE");
    expect(lineaires.length).toBeGreaterThan(0);
    for (const l of lineaires) expect(l.pctLocataire).toBeNull();
  });

  it("date invalide : champ à vérifier ; dépôt déjà saisi conservé", async () => {
    const { dossier } = await dossierPret();
    await prisma.dossier.update({ where: { id: dossier.id }, data: { depotCentimes: 12300 } });
    const ia = new FauxClientIA({
      extraireEdl: async (e) => {
        const base = JSON.parse(readFileSync(path.join(import.meta.dirname, `../fixtures/ia/edl-${e.role === "SORTIE" ? "sortie" : "entree"}.json`), "utf8")) as EdlExtrait;
        return e.role === "SORTIE" ? { ...base, dateEtatDesLieux: "2024-13-45" } : base;
      },
    });
    await analyserDossier(dossier.id, ia);
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.dateSortie).toBeNull();
    expect(d.champsAVerifier).toContain("dateSortie");
    expect(d.depotCentimes).toBe(12300);
  });

  it("plusieurs documents par rôle (PDF + image) : fusion et refs numérotées", async () => {
    const agence = await creerAgenceTest();
    const dossier = await prisma.dossier.create({ data: { agenceId: agence.id } });
    const jpeg = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#468" } }).jpeg().toBuffer();
    await ajouterDoc(agence.id, dossier.id, "ENTREE", fixture("edl-entree.pdf"), "application/pdf");
    await ajouterDoc(agence.id, dossier.id, "ENTREE", jpeg, "image/jpeg", "photo.jpg");
    await ajouterDoc(agence.id, dossier.id, "SORTIE", fixture("edl-sortie.pdf"), "application/pdf");
    const appels: { role: string; refs: string[]; image: boolean }[] = [];
    const ia = new FauxClientIA({
      extraireEdl: async (e) => {
        appels.push({ role: e.role, refs: e.photos.map((p) => p.ref), image: !!e.image });
        const base = JSON.parse(readFileSync(path.join(import.meta.dirname, `../fixtures/ia/edl-${e.role === "SORTIE" ? "sortie" : "entree"}.json`), "utf8")) as EdlExtrait;
        return e.image ? { ...base, pieces: [{ nom: "Cave", elements: [] }], adresseLogement: "autre", dateEtatDesLieux: "1999-01-01", champsIncertains: ["x"] } : base;
      },
    });
    await analyserDossier(dossier.id, ia);
    expect(appels.filter((a) => a.role === "ENTREE").map((a) => a.refs)).toEqual([["E1", "E2", "E3"], ["E4"]]);
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.analyse).toBe("TERMINEE");
    expect(d.adresseLogement).toBe("12 rue des Lilas, 44000 Nantes"); // premier non nul
    expect(d.champsAVerifier).toContain("x");
    const r = d.resultatIA as { entree: EdlExtrait };
    expect(r.entree.pieces.map((p) => p.nom)).toContain("Cave");
    expect(await prisma.photo.count({ where: { dossierId: dossier.id, refIA: "E4" } })).toBe(1);
  });

  const fixtureIA = (role: string) =>
    JSON.parse(readFileSync(path.join(import.meta.dirname, `../fixtures/ia/edl-${role === "SORTIE" ? "sortie" : "entree"}.json`), "utf8")) as EdlExtrait;

  it("avertissement des photos retirées : pluriel et singulier", async () => {
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA({ refsRetirees: ["E1", "S2"] })); // 2 documents × 2 refs
    let d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.avertissements).toContain("4 photos n'ont pas pu être envoyées à l'analyse (volume trop important)");
    const agence = await creerAgenceTest();
    const un = await prisma.dossier.create({ data: { agenceId: agence.id } });
    await ajouterDoc(agence.id, un.id, "ENTREE", fixture("edl-entree.pdf"), "application/pdf");
    const jpeg = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#468" } }).jpeg().toBuffer();
    await ajouterDoc(agence.id, un.id, "SORTIE", jpeg, "image/jpeg", "s.jpg");
    let n = 0;
    await analyserDossier(un.id, Object.assign(new FauxClientIA({ extraireEdl: async (e) => fixtureIA(e.role) }), {
      refsRetireesDernierAppel: () => (n++ === 0 ? ["E1"] : []),
    }));
    d = await prisma.dossier.findUniqueOrThrow({ where: { id: un.id } });
    expect(d.avertissements).toContain("1 photo n'a pas pu être envoyée à l'analyse (volume trop important)");
  });

  it("dateEntree : repli sur la date d'entrée dans les lieux, puis sur celle de la sortie", async () => {
    const { dossier } = await dossierPret();
    await analyserDossier(dossier.id, new FauxClientIA({
      extraireEdl: async (e) => ({ ...fixtureIA(e.role), dateEtatDesLieux: e.role === "ENTREE" ? null : "2024-12-01", dateEntreeDansLesLieux: e.role === "ENTREE" ? "2021-11-15" : null }),
    }));
    let d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id } });
    expect(d.dateEntree?.toISOString()).toBe("2021-11-15T00:00:00.000Z");

    const { dossier: d2 } = await dossierPret();
    await analyserDossier(d2.id, new FauxClientIA({
      extraireEdl: async (e) => ({ ...fixtureIA(e.role), dateEtatDesLieux: e.role === "ENTREE" ? null : "2024-12-01", dateEntreeDansLesLieux: e.role === "ENTREE" ? "pas une date" : "2020-05-02" }),
    }));
    d = await prisma.dossier.findUniqueOrThrow({ where: { id: d2.id } });
    expect(d.dateEntree?.toISOString()).toBe("2020-05-02T00:00:00.000Z");

    const { dossier: d3 } = await dossierPret();
    await analyserDossier(d3.id, new FauxClientIA({ extraireEdl: async (e) => ({ ...fixtureIA(e.role), dateEtatDesLieux: e.role === "ENTREE" ? null : "2024-12-01", dateEntreeDansLesLieux: null }) }));
    d = await prisma.dossier.findUniqueOrThrow({ where: { id: d3.id } });
    expect(d.dateEntree).toBeNull();
    expect(d.champsAVerifier).toContain("dateEntree");
  });

  it("analyse déjà en cours (récente) : l'exécution concurrente ne touche à rien", async () => {
    const { dossier } = await dossierPret();
    const debut = new Date(Date.now() - 60_000);
    await prisma.dossier.update({ where: { id: dossier.id }, data: { analyse: "EN_COURS", analyseDebutLe: debut } });
    const appels = vi.fn();
    const r = await analyserDossier(dossier.id, new FauxClientIA({ extraireEdl: async (e) => (appels(), fixtureIA(e.role)) }));
    expect(r.reessayer).toBe(false);
    expect(appels).not.toHaveBeenCalled();
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: true } });
    expect(d.analyse).toBe("EN_COURS");
    expect(d.analyseDebutLe?.getTime()).toBe(debut.getTime());
    expect(d.lignes).toHaveLength(0);
  });

  it("analyse bloquée EN_COURS depuis 40 min : reprise et terminée", async () => {
    const { dossier } = await dossierPret();
    await prisma.dossier.update({ where: { id: dossier.id }, data: { analyse: "EN_COURS", analyseDebutLe: new Date(Date.now() - 40 * 60_000) } });
    await analyserDossier(dossier.id, new FauxClientIA());
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: true } });
    expect(d.analyse).toBe("TERMINEE");
    expect(d.lignes).toHaveLength(5);
  });

  it("une exécution périmée ne publie pas son résultat sur celui d'une plus récente", async () => {
    const { dossier } = await dossierPret();
    // Pendant la comparaison, une autre exécution reprend la réclamation.
    const ia = new FauxClientIA({
      comparer: async () => {
        await prisma.dossier.update({ where: { id: dossier.id }, data: { analyseDebutLe: new Date(Date.now() + 1000) } });
        return JSON.parse(readFileSync(path.join(import.meta.dirname, "../fixtures/ia/comparaison.json"), "utf8"));
      },
    });
    await analyserDossier(dossier.id, ia);
    const d = await prisma.dossier.findUniqueOrThrow({ where: { id: dossier.id }, include: { lignes: true, photos: true } });
    expect(d.analyse).toBe("EN_COURS");
    expect(d.lignes).toHaveLength(0);
    expect(d.photos).toHaveLength(0);
  });
});
