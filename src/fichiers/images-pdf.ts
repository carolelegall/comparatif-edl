import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

const COTE_MIN = 200;
const MAX_PHOTOS = 90;
const COTE_MAX = 1600;

type Candidate = { page: number; num: number; fichier: string; surface: number };

/** Extrait les photos d'un PDF (hors logos/signatures < 200 px), au plus 90, en JPEG q80 de 1600 px max. */
export async function extrairePhotosPdf(
  pdf: Buffer,
): Promise<{ photos: { page: number; data: Buffer }[]; avertissement: string | null }> {
  const dossier = await mkdtemp(path.join(tmpdir(), "edl-img-"));
  try {
    await writeFile(path.join(dossier, "source.pdf"), pdf);
    try {
      await execFileAsync("pdfimages", ["-png", "-p", "source.pdf", "img"], { cwd: dossier, timeout: 120_000, maxBuffer: 10 * 1024 * 1024 });
    } catch {
      throw new Error("Impossible de lire les images de ce PDF (fichier corrompu ou protégé).");
    }

    const candidats: Candidate[] = [];
    for (const f of await readdir(dossier)) {
      const m = /^img-(\d+)-(\d+)\.png$/.exec(f);
      if (!m) continue;
      const meta = await sharp(path.join(dossier, f)).metadata();
      const l = meta.width ?? 0;
      const h = meta.height ?? 0;
      if (l < COTE_MIN || h < COTE_MIN) continue;
      candidats.push({ page: Number(m[1]), num: Number(m[2]), fichier: f, surface: l * h });
    }

    const trouvees = candidats.length;
    const ordreOriginal = (a: Candidate, b: Candidate) => a.page - b.page || a.num - b.num;
    const gardees = [...candidats]
      .sort((a, b) => b.surface - a.surface || ordreOriginal(a, b))
      .slice(0, MAX_PHOTOS)
      .sort(ordreOriginal);

    const photos: { page: number; data: Buffer }[] = [];
    for (const c of gardees) {
      const data = await sharp(await readFile(path.join(dossier, c.fichier)))
        .resize({ width: COTE_MAX, height: COTE_MAX, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
      photos.push({ page: c.page, data });
    }
    return {
      photos,
      avertissement: trouvees > MAX_PHOTOS ? `${trouvees} photos trouvées, ${MAX_PHOTOS} conservées` : null,
    };
  } finally {
    await rm(dossier, { recursive: true, force: true });
  }
}
