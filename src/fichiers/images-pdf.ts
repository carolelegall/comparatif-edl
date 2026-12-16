import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { TAILLE_MAX_OCTETS } from "./verifier";

const execFileAsync = promisify(execFile);

const COTE_MIN = 200;
/**
 * Photos conservées par PDF, pour l'agence (visionneuse, choix des photos d'une ligne). L'IA en reçoit au plus 90
 * (voir src/ia/taille.ts) : ce plafond ne change donc pas le coût d'une analyse.
 */
export const MAX_PHOTOS = 300;
const COTE_MAX = 2048;
// Large : un PDF de 40 pages riche en photos sur un petit serveur ; les photos JPEG sont copiées telles quelles (rapide).
const DELAI_PDFIMAGES_MS = 300_000;
const VOLUME_MAX_OCTETS = 500 * 1024 * 1024;
const PIXELS_MAX = 100_000_000;

/** Ré-encode une image en JPEG q85, 2048 px max (jamais agrandie), orientation EXIF appliquée. Toute Photo stockée est un JPEG. */
export async function versJpeg(data: Buffer): Promise<Buffer> {
  return sharp(data, { limitInputPixels: PIXELS_MAX })
    .rotate()
    .resize({ width: COTE_MAX, height: COTE_MAX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function pdfimages(args: string[], cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync("pdfimages", args, { cwd, timeout: DELAI_PDFIMAGES_MS, maxBuffer: 10 * 1024 * 1024 });
    return stdout;
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { killed?: boolean; signal?: string | null };
    if (err.code === "ENOENT") throw new Error("Outil d'extraction des photos indisponible (poppler-utils).", { cause: e });
    if (err.killed || err.signal === "SIGTERM") throw new Error("L'extraction des photos a pris trop de temps.", { cause: e });
    throw new Error("Impossible de lire les images de ce PDF (fichier corrompu ou protégé).", { cause: e });
  }
}

type Candidate = { page: number; num: number; fichier: string; surface: number };

/** Extrait les photos d'un PDF (hors logos/signatures < 200 px), au plus `max` (les plus grandes), en JPEG q85 de 2048 px max. */
export async function extrairePhotosPdf(
  pdf: Buffer,
  max: number = MAX_PHOTOS,
): Promise<{ photos: { page: number; data: Buffer }[]; avertissement: string | null }> {
  if (pdf.length > TAILLE_MAX_OCTETS) throw new Error("Le PDF dépasse la taille maximale de 50 Mo.");
  const dossier = await mkdtemp(path.join(tmpdir(), "edl-img-"));
  try {
    await writeFile(path.join(dossier, "source.pdf"), pdf);
    // Ne garde que les vraies images : exclut masques de transparence (smask, mask, stencil).
    const liste = await pdfimages(["-list", "source.pdf"], dossier);
    const vraies = new Set<string>();
    for (const ligne of liste.split("\n").slice(2)) {
      const [page, num, type] = ligne.trim().split(/\s+/);
      if (type === "image") vraies.add(`img-${page.padStart(3, "0")}-${num.padStart(3, "0")}`);
    }
    // -j : les photos JPEG du PDF sont copiées sans ré-encodage (le PNG de grandes photos est très lent) ; les autres en PNG.
    await pdfimages(["-j", "-png", "-p", "source.pdf", "img"], dossier);

    const fichiers = await readdir(dossier);
    let volume = 0;
    for (const f of fichiers) volume += (await stat(path.join(dossier, f))).size;
    if (volume > VOLUME_MAX_OCTETS) throw new Error("Les images de ce PDF sont trop volumineuses pour être traitées.");

    const candidats: Candidate[] = [];
    for (const f of fichiers) {
      const m = /^(img-(\d+)-(\d+))\.(png|jpg)$/.exec(f);
      if (!m || !vraies.has(m[1])) continue;
      const meta = await sharp(path.join(dossier, f), { limitInputPixels: PIXELS_MAX }).metadata();
      const l = meta.width ?? 0;
      const h = meta.height ?? 0;
      if (l < COTE_MIN || h < COTE_MIN) continue;
      candidats.push({ page: Number(m[2]), num: Number(m[3]), fichier: f, surface: l * h });
    }

    const trouvees = candidats.length;
    const ordreOriginal = (a: Candidate, b: Candidate) => a.page - b.page || a.num - b.num;
    const gardees = [...candidats]
      .sort((a, b) => b.surface - a.surface || ordreOriginal(a, b))
      .slice(0, max)
      .sort(ordreOriginal);

    const photos: { page: number; data: Buffer }[] = [];
    for (const c of gardees) photos.push({ page: c.page, data: await versJpeg(await readFile(path.join(dossier, c.fichier))) });
    return {
      photos,
      avertissement: trouvees > max ? `${trouvees} photos trouvées, ${max} conservées` : null,
    };
  } finally {
    await rm(dossier, { recursive: true, force: true });
  }
}
