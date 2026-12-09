import { existsSync } from "node:fs";
import { chromium, type Browser } from "playwright-core";
import { prisma } from "@/src/db";
import { NonTrouve } from "@/src/dossiers/depot";
import { creerJetonImpression } from "./jeton-impression";

const DELAI_MS = 30_000;
const GENERATIONS_SIMULTANEES = 2;
const CHROMIUM_PAR_DEFAUT = "/opt/pw-browsers/chromium";

/** Adresse interne de l'application, telle que le navigateur sans tête la joint (jamais l'adresse publique). */
const urlInterne = () => process.env.APP_URL_INTERNE || `http://127.0.0.1:${process.env.PORT ?? 3000}`;

function cheminChromium(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  return existsSync(CHROMIUM_PAR_DEFAUT) ? CHROMIUM_PAR_DEFAUT : undefined; // sinon : navigateur installé par Playwright
}

let navigateur: Promise<Browser> | null = null;

/** Une seule instance de Chromium, lancée à la demande ; relancée si elle s'est arrêtée. */
function obtenirNavigateur(): Promise<Browser> {
  if (!navigateur) {
    const lancement = chromium.launch({ executablePath: cheminChromium(), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    navigateur = lancement.then(
      (b) => {
        b.on("disconnected", () => {
          if (navigateur === lancement) navigateur = null;
        });
        return b;
      },
      (e) => {
        navigateur = null;
        throw e;
      },
    );
  }
  return navigateur;
}

/** Au plus `GENERATIONS_SIMULTANEES` générations à la fois ; les autres attendent leur tour. */
let actives = 0;
const enAttente: (() => void)[] = [];
async function acquerir(): Promise<void> {
  if (actives < GENERATIONS_SIMULTANEES) {
    actives++;
    return;
  }
  await new Promise<void>((r) => enAttente.push(r)); // la place est transmise par `liberer`
}
function liberer(): void {
  const suivant = enAttente.shift();
  if (suivant) suivant();
  else actives--;
}

/**
 * PDF A4 des imputations d'un dossier de l'agence. Chromium charge la page d'impression avec un jeton interne
 * à usage unique (60 s) ; la mise en page (marges, numéros de page, pied de page) vient du CSS de cette page.
 * Lève NonTrouve si le dossier n'appartient pas à l'agence.
 */
export async function genererPdf(agenceId: string, dossierId: string): Promise<Buffer> {
  if (!(await prisma.dossier.findFirst({ where: { id: dossierId, agenceId }, select: { id: true } }))) throw new NonTrouve("Dossier introuvable");
  await acquerir();
  try {
    const jeton = await creerJetonImpression(agenceId, dossierId);
    const url = `${urlInterne()}/dossiers/${encodeURIComponent(dossierId)}/imprimer?jeton=${encodeURIComponent(jeton)}`;
    const navig = await obtenirNavigateur();
    const page = await navig.newPage({ locale: "fr-FR", timezoneId: "Europe/Paris" });
    // Délai global : fermer la page fait échouer l'étape en cours (page.pdf n'a pas de délai propre).
    const minuteur = setTimeout(() => void page.close().catch(() => undefined), DELAI_MS);
    try {
      page.setDefaultTimeout(DELAI_MS);
      const reponse = await page.goto(url, { waitUntil: "networkidle", timeout: DELAI_MS });
      if (!reponse?.ok()) throw new Error(`Page d'impression indisponible (HTTP ${reponse?.status() ?? "?"}).`);
      await page.evaluate(() => document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)))));
      await page.emulateMedia({ media: "print" });
      const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
      return Buffer.from(pdf);
    } finally {
      clearTimeout(minuteur);
      await page.close().catch(() => undefined);
    }
  } finally {
    liberer();
  }
}
