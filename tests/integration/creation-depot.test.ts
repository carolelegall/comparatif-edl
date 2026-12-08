import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "@/src/db";
import { creerDossierDepuisRequete } from "@/src/dossiers/creer-depuis-requete";
import { MSG_CORPS_TROP_GROS, MSG_TROP_GROS } from "@/src/dossiers/recevoir-depot";
import { corpsMultipart, MO, type PartieChamp, type PartieFichier } from "../multipart";
import { creerAgenceTest } from "./helpers";

let racine: string;
beforeAll(() => {
  racine = mkdtempSync(path.join(tmpdir(), "edl-depot-"));
  process.env.STOCKAGE = "local";
  process.env.STOCKAGE_DIR = racine;
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

function requete(parties: (PartieFichier | PartieChamp)[]) {
  const c = corpsMultipart(parties);
  const req = new Request("http://x/api/dossiers", {
    method: "POST",
    body: c.web,
    headers: { "content-type": c.contentType },
    duplex: "half",
  } as RequestInit);
  return { req, c };
}
const fichiersStockes = (agenceId: string) => {
  const dossiers = path.join(racine, "agences", agenceId, "dossiers");
  return existsSync(dossiers) ? readdirSync(dossiers, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length : 0;
};

describe("creerDossierDepuisRequete (refus : rien ne subsiste)", () => {
  it("fichier de plus de 50 Mo : 400 avec le message de découpage, dossier et fichiers supprimés", async () => {
    const agence = await creerAgenceTest();
    const { req } = requete([
      { champ: "entree", nom: "petit.pdf", octets: 1000 },
      { champ: "sortie", nom: "gros.pdf", octets: 120 * MO },
    ]);
    const rep = await creerDossierDepuisRequete(agence.id, req);
    expect(rep.status).toBe(400);
    expect((await rep.json()).erreur).toBe(MSG_TROP_GROS);
    expect(await prisma.dossier.count({ where: { agenceId: agence.id } })).toBe(0);
    expect(fichiersStockes(agence.id)).toBe(0);
  });

  it("corps de plus de 200 Mo : 413, rien ne subsiste", async () => {
    const agence = await creerAgenceTest();
    const { req, c } = requete(Array.from({ length: 6 }, (_, i) => ({ champ: i % 2 ? "sortie" : "entree", nom: `${i}.pdf`, octets: 45 * MO })));
    const rep = await creerDossierDepuisRequete(agence.id, req);
    expect(rep.status).toBe(413);
    expect((await rep.json()).erreur).toBe(MSG_CORPS_TROP_GROS);
    expect(c.lu()).toBeLessThan(230 * MO);
    expect(await prisma.dossier.count({ where: { agenceId: agence.id } })).toBe(0);
    expect(fichiersStockes(agence.id)).toBe(0);
  }, 60_000);

  it("Content-Length annoncé au-delà de 200 Mo : 413 avant toute lecture", async () => {
    const agence = await creerAgenceTest();
    const { req } = requete([{ champ: "entree", nom: "a.pdf", octets: 10 }]);
    const annonce = new Request(req, { headers: { "content-type": req.headers.get("content-type")!, "content-length": String(201 * MO) }, duplex: "half" } as RequestInit);
    expect((await creerDossierDepuisRequete(agence.id, annonce)).status).toBe(413);
    expect(await prisma.dossier.count({ where: { agenceId: agence.id } })).toBe(0);
  });

  it("zone vide, mauvais format après un fichier valide, dépôt invalide ou trop grand : 400 et rien ne subsiste", async () => {
    const agence = await creerAgenceTest();
    const cas: (PartieFichier | PartieChamp)[][] = [
      [{ champ: "entree", nom: "a.pdf", octets: 100 }],
      [{ champ: "entree", nom: "a.pdf", octets: 100 }, { champ: "sortie", nom: "b.txt", octets: 100, entete: "bonjour" }],
      [{ champ: "entree", nom: "a.pdf", octets: 100 }, { champ: "sortie", nom: "b.pdf", octets: 100 }, { champ: "depot", valeur: "beaucoup" }],
      [{ champ: "entree", nom: "a.pdf", octets: 100 }, { champ: "sortie", nom: "b.pdf", octets: 100 }, { champ: "depot", valeur: "99999999999" }],
    ];
    for (const parties of cas) {
      const rep = await creerDossierDepuisRequete(agence.id, requete(parties).req);
      expect(rep.status).toBe(400);
    }
    expect(await prisma.dossier.count({ where: { agenceId: agence.id } })).toBe(0);
    expect(fichiersStockes(agence.id)).toBe(0);
  });
});
