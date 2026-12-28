import { readFileSync } from "node:fs";
import path from "node:path";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { ErreurDepot, MSG_CORPS_TROP_GROS, MSG_FORMAT, MSG_TROP_GROS, recevoirDepot, type OptionsReception } from "@/src/dossiers/recevoir-depot";
import { corpsMultipart, MO } from "../multipart";

const puits = () =>
  new Writable({
    write(_c, _e, cb) {
      cb();
    },
  });

function options(extra: Partial<OptionsReception> = {}) {
  const cles: string[] = [];
  const recus: { nom: string; taille: number; mime: string }[] = [];
  const o: OptionsReception = {
    nouvelleCle: () => {
      const c = `cle-${cles.length}`;
      cles.push(c);
      return c;
    },
    ecrireFlux: (_cle, flux) => pipeline(flux, puits()),
    fichierRecu: async (f) => void recus.push({ nom: f.nom, taille: f.taille, mime: f.mime }),
    ...extra,
  };
  return { o, cles, recus };
}

const refus = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErreurDepot) return e;
    throw e;
  }
  throw new Error("refus attendu");
};

describe("recevoirDepot", () => {
  it("reçoit fichiers et champ depot, type reconnu d'après les octets", async () => {
    const { o, recus } = options();
    const c = corpsMultipart([
      { champ: "entree", nom: "a.pdf", octets: 1000 },
      { champ: "sortie", nom: "b.png", octets: 500, entete: "\x89PNG\r\n\x1a\n" },
      { champ: "depot", valeur: "800" },
    ]);
    const r = await recevoirDepot(c.web, c.contentType, o);
    expect(r).toEqual({ depot: "800", nb: { ENTREE: 1, SORTIE: 1 } });
    expect(recus).toEqual([
      { nom: "a.pdf", taille: 1000, mime: "application/pdf" },
      { nom: "b.png", taille: 500, mime: "image/png" },
    ]);
  });

  it("conserve les accents du nom de fichier (UTF-8)", async () => {
    const { o, recus } = options();
    const nom = "État des lieux d'entrée – appartement n°3.pdf";
    const c = corpsMultipart([{ champ: "entree", nom, octets: 100 }]);
    await recevoirDepot(c.web, c.contentType, o);
    expect(recus[0].nom).toBe(nom);
  });

  it("accepte un petit PDF (moins de 8 octets)", async () => {
    const { o, recus } = options();
    const c = corpsMultipart([{ champ: "entree", nom: "p.pdf", octets: 5, entete: "%PDF-" }]);
    await recevoirDepot(c.web, c.contentType, o);
    expect(recus[0]).toMatchObject({ taille: 5, mime: "application/pdf" });
  });

  it("refuse un type inconnu, un champ inconnu, trop de fichiers", async () => {
    let c = corpsMultipart([{ champ: "entree", nom: "a.txt", octets: 100, entete: "bonjour" }]);
    expect((await refus(recevoirDepot(c.web, c.contentType, options().o))).message).toBe(MSG_FORMAT);
    c = corpsMultipart([{ champ: "autre", nom: "a.pdf", octets: 100 }]);
    expect((await refus(recevoirDepot(c.web, c.contentType, options().o))).status).toBe(400);
    c = corpsMultipart(Array.from({ length: 11 }, (_, i) => ({ champ: "entree", nom: `${i}.pdf`, octets: 100 })));
    expect((await refus(recevoirDepot(c.web, c.contentType, options().o))).message).toMatch(/10 fichiers maximum/);
  });

  it("fichier de plus de 50 Mo : refusé dès le dépassement, rien n'est écrit au-delà", async () => {
    let ecrits = 0;
    const { o } = options({
      ecrireFlux: (_cle, flux) =>
        pipeline(flux, new Writable({ write(c, _e, cb) { ecrits += c.length; cb(); } })),
    });
    const c = corpsMultipart([{ champ: "entree", nom: "gros.pdf", octets: 190 * MO }]);
    const e = await refus(recevoirDepot(c.web, c.contentType, o));
    expect(e).toMatchObject({ status: 400, message: MSG_TROP_GROS });
    expect(ecrits).toBeLessThanOrEqual(50 * MO);
  });

  it("corps de plus de 200 Mo : 413, sans lire la suite", async () => {
    const { o } = options();
    const c = corpsMultipart(Array.from({ length: 8 }, (_, i) => ({ champ: "entree", nom: `${i}.pdf`, octets: 45 * MO })));
    const e = await refus(recevoirDepot(c.web, c.contentType, o));
    expect(e).toMatchObject({ status: 413, message: MSG_CORPS_TROP_GROS });
    expect(c.lu()).toBeLessThan(230 * MO);
    expect(c.lu()).toBeGreaterThan(190 * MO);
  });

  it("mémoire en flux : 150 Mo reçus (3 fichiers de 50 Mo) pour moins de 80 Mo de RSS supplémentaire", async () => {
    const { o, recus } = options();
    const c = corpsMultipart([
      { champ: "entree", nom: "a.pdf", octets: 50 * MO },
      { champ: "entree", nom: "b.pdf", octets: 50 * MO },
      { champ: "sortie", nom: "c.pdf", octets: 50 * MO },
    ]);
    global.gc?.();
    const base = process.memoryUsage().rss;
    let pic = base;
    const minuteur = setInterval(() => (pic = Math.max(pic, process.memoryUsage().rss)), 5);
    try {
      await recevoirDepot(c.web, c.contentType, o);
    } finally {
      clearInterval(minuteur);
    }
    expect(recus.reduce((n, f) => n + f.taille, 0)).toBe(150 * MO);
    const delta = (Math.max(pic, process.memoryUsage().rss) - base) / MO;
    console.info(`RSS supplémentaire au pic : ${delta.toFixed(0)} Mo pour 150 Mo reçus`);
    expect(delta).toBeLessThan(80);
  }, 60_000);

  it("refus au milieu d'un morceau unique contenant tous les fichiers : ne reste pas en attente", async () => {
    const B = "XX";
    let corps = "";
    for (let i = 0; i < 11; i++) corps += `--${B}\r\nContent-Disposition: form-data; name="entree"; filename="a${i}.pdf"\r\n\r\n%PDF-1.4 aaaaaaaaaaaaaaa\r\n`;
    corps += `--${B}--\r\n`;
    const web = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(Buffer.from(corps)); c.close(); } });
    const r = await Promise.race([
      recevoirDepot(web, `multipart/form-data; boundary=${B}`, {
        nouvelleCle: () => "k", ecrireFlux: (_c, f) => pipeline(f, new Writable({ write(_x, _e, cb) { cb(); } })), fichierRecu: async () => {},
      }).catch((e) => e.message),
      new Promise((r) => setTimeout(() => r("TIMEOUT"), 3000)),
    ]);
    expect(r).toMatch(/10 fichiers/);
  });

  for (const pas of [1e9, 16384, 65536]) {
  it(`refus (11e fichier) avec tout le corps déjà reçu, par morceaux de ${pas} octets : la réception se termine`, async () => {
    const B = "XX";
    const pdf = readFileSync(path.resolve("tests/fixtures/edl-entree.pdf")).toString("latin1");
    let corps = "";
    for (let i = 0; i < 11; i++) corps += `--${B}\r\nContent-Disposition: form-data; name="entree"; filename="a${i}.pdf"\r\nContent-Type: application/pdf\r\n\r\n${pdf}\r\n`;
    corps += `--${B}\r\nContent-Disposition: form-data; name="sortie"; filename="s.pdf"\r\nContent-Type: application/pdf\r\n\r\n${pdf}\r\n--${B}--\r\n`;
    const buf = Buffer.from(corps, "latin1");
    const web = new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < buf.length; i += pas) c.enqueue(buf.subarray(i, i + pas)); c.close(); } });
    const r = await Promise.race([
      recevoirDepot(web, `multipart/form-data; boundary=${B}`, {
        nouvelleCle: () => "k", ecrireFlux: (_c, f) => pipeline(f, new Writable({ write(_x, _e, cb) { cb(); } })), fichierRecu: async () => {},
      }).catch((e) => e.message),
      new Promise((r) => setTimeout(() => r("TIMEOUT"), 3000)),
    ]);
    expect(r).toMatch(/10 fichiers/);
  });
  }
});
