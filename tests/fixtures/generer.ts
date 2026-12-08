/**
 * Génère les EDL fictifs de test : `npx tsx tests/fixtures/generer.ts`.
 * Les PDF produits sont commités ; ce script sert à les régénérer.
 */
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import sharp from "sharp";
import { writeFileSync } from "node:fs";
import path from "node:path";

const DIR = import.meta.dirname;
const A4: [number, number] = [595, 842];

async function image(l: number, h: number, teinte: number, legende: string, forme: number): Promise<Buffer> {
  const couleur = `hsl(${teinte % 360}, 55%, 55%)`;
  const contraste = `hsl(${(teinte + 150) % 360}, 70%, 25%)`;
  const formes = [
    `<circle cx="${l / 2}" cy="${h / 2}" r="${Math.min(l, h) / 4}" fill="${contraste}"/>`,
    `<rect x="${l / 4}" y="${h / 4}" width="${l / 2}" height="${h / 2}" fill="${contraste}"/>`,
    `<polygon points="${l / 2},${h / 5} ${l * 0.8},${h * 0.8} ${l * 0.2},${h * 0.8}" fill="${contraste}"/>`,
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}">
    <rect width="100%" height="100%" fill="${couleur}"/>${formes[forme % 3]}
    <text x="12" y="${h - 14}" font-size="${Math.max(14, Math.round(h / 12))}" font-family="DejaVu Sans, sans-serif" fill="white">${legende}</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 70 }).toBuffer();
}

type Ctx = { pdf: PDFDocument; police: PDFFont; gras: PDFFont };
async function ctx(): Promise<Ctx> {
  const pdf = await PDFDocument.create();
  return { pdf, police: await pdf.embedFont(StandardFonts.Helvetica), gras: await pdf.embedFont(StandardFonts.HelveticaBold) };
}
function texte(c: Ctx, p: PDFPage, t: string, x: number, y: number, taille = 10, gras = false) {
  p.drawText(t, { x, y, size: taille, font: gras ? c.gras : c.police, color: rgb(0.1, 0.1, 0.1) });
}
async function inserer(c: Ctx, p: PDFPage, jpeg: Buffer, x: number, y: number, l: number, h: number) {
  p.drawImage(await c.pdf.embedJpg(jpeg), { x, y, width: l, height: h });
}

async function entree() {
  const c = await ctx();
  const logo = await image(120, 60, 200, "ImmoSoft", 0);
  const pieces: [string, [string, string, string][]][] = [
    ["Séjour", [["Murs", "Bon état", "Peinture blanche récente"], ["Sol", "Neuf", "Parquet stratifié"], ["Fenêtres", "Bon état", "Double vitrage"], ["Prises", "Neuf", ""]]],
    ["Cuisine", [["Plan de travail", "Neuf", "Stratifié"], ["Évier", "Bon état", "Inox"], ["Plaques", "Neuf", "Vitrocéramique"], ["Murs", "Bon état", "Faïence"]]],
    ["Chambre", [["Murs", "Bon état", "Peinture beige"], ["Sol", "Neuf", "Moquette grise"], ["Fenêtre", "Bon état", ""], ["Tringle à rideaux", "Neuf", "Posée"]]],
    ["Salle de bains", [["Baignoire", "Bon état", "Émail intact"], ["Lavabo", "Neuf", ""], ["Murs", "Bon état", "Carrelage blanc"], ["Robinetterie", "Usagé", "Légère trace de calcaire"]]],
  ];
  const photos: [number, string][] = [[0, "Sejour"], [1, "Cuisine"], [2, "Chambre"]];
  let n = 0;
  for (let i = 0; i < pieces.length; i++) {
    const p = c.pdf.addPage(A4);
    if (i === 0) {
      await inserer(c, p, logo, 440, 770, 120, 60);
      texte(c, p, "ImmoSoft - Etat des lieux d'entrée", 40, 800, 16, true);
      texte(c, p, "Date : 01/12/2021", 40, 780);
      texte(c, p, "Locataire : M. Jean Durand", 40, 765);
      texte(c, p, "Logement : 12 rue des Lilas, 44000 Nantes", 40, 750);
      texte(c, p, "Dépôt de garantie : 800 €", 40, 735);
    }
    const [nom, lignes] = pieces[i];
    texte(c, p, `Pièce : ${nom}`, 40, 700, 13, true);
    texte(c, p, "Élément", 40, 675, 10, true);
    texte(c, p, "État", 200, 675, 10, true);
    texte(c, p, "Observations", 300, 675, 10, true);
    lignes.forEach(([e, s, o], k) => {
      const y = 655 - k * 20;
      p.drawLine({ start: { x: 40, y: y - 5 }, end: { x: 550, y: y - 5 }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7) });
      texte(c, p, e, 40, y); texte(c, p, s, 200, y); texte(c, p, o, 300, y);
    });
    const ph = photos.find(([pg]) => pg === i);
    if (ph) await inserer(c, p, await image(640, 480, 30 + 70 * n++, ph[1], n), 40, 450, 320, 240);
    texte(c, p, `Page ${i + 1} / ${pieces.length}`, 270, 30, 8);
  }
  writeFileSync(path.join(DIR, "edl-entree.pdf"), await c.pdf.save());
}

async function sortie() {
  const c = await ctx();
  const logo = await image(100, 50, 20, "EDL+", 1);
  const pieces: [string, string][] = [
    ["Séjour", "Murs : Usagé. On relève 6 trous de cheville au mur du séjour (côté fenêtre). Sol : Très bon. Fenêtres : Très bon."],
    ["Chambre", "Murs : Usagé. Tringle à rideaux arrachée, rebouchage nécessaire. Moquette : Dégradé, tachée près de la fenêtre."],
    ["Cuisine", "Plan de travail : Très bon. Évier : Usagé. Plaques : Très bon. Détecteur de fumée (DAAF) : absent."],
    ["Salle de bains", "Baignoire : Usagé. Lavabo : Très bon. Carrelage : Très bon. Robinetterie : Usagé, calcaire."],
  ];
  // [page, légende] : 6 photos
  const photos: [number, string][] = [[0, "Murs sejour"], [0, "Trous"], [1, "Tringle"], [1, "Moquette"], [2, "DAAF"], [3, "SdB"]];
  let n = 0;
  for (let i = 0; i < pieces.length; i++) {
    const p = c.pdf.addPage(A4);
    if (i === 0) {
      await inserer(c, p, logo, 480, 780, 80, 40);
      texte(c, p, "Constat de sortie", 40, 800, 18, true);
      texte(c, p, "Date de l'état des lieux : 01/12/2024", 40, 775);
      texte(c, p, "Locataire sortant : M. Jean Durand", 40, 760);
      texte(c, p, "Adresse du logement : 12 rue des Lilas, 44000 Nantes", 40, 745);
      texte(c, p, "Nouvelle adresse du locataire : 8 rue des Mimosas, 44000 Nantes", 40, 730);
      texte(c, p, "Dépôt de garantie versé : 800 €", 40, 715);
    }
    const [nom, paragraphe] = pieces[i];
    texte(c, p, nom.toUpperCase(), 40, 690, 13, true);
    // Paragraphe coupé en lignes de ~80 caractères.
    const mots = paragraphe.split(" ");
    let ligne = "", y = 670;
    for (const m of mots) {
      if ((ligne + " " + m).length > 80) { texte(c, p, ligne, 40, y); y -= 14; ligne = m; } else ligne = ligne ? `${ligne} ${m}` : m;
    }
    texte(c, p, ligne, 40, y);
    for (const [k, [, leg]] of photos.filter(([pg]) => pg === i).entries()) {
      await inserer(c, p, await image(600, 450, 10 + 55 * n, leg, n), 40 + k * 260, 380, 240, 180);
      n++;
    }
    texte(c, p, `${i + 1}/${pieces.length}`, 285, 30, 8);
  }
  writeFileSync(path.join(DIR, "edl-sortie.pdf"), await c.pdf.save());
}

async function cent10() {
  const c = await ctx();
  for (let i = 0; i < 110; i++) {
    const p = c.pdf.addPage([300, 300]);
    texte(c, p, `Photo ${i + 1}`, 20, 280, 10, true);
    const l = 220 + (i % 5) * 40, h = 220 + (i % 3) * 40;
    await inserer(c, p, await image(l, h, i * 37, `n${i + 1}`, i), 20, 20, 200, 200);
  }
  writeFileSync(path.join(DIR, "edl-110-photos.pdf"), await c.pdf.save());
}

async function main() {
  await entree();
  await sortie();
  await cent10();
}
main();
