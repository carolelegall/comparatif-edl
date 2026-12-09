import { existsSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { prisma } from "@/src/db";
import { NonTrouve } from "@/src/dossiers/depot";
import { creerJetonImpression } from "./jeton-impression";
import { creerPool } from "./pool-rendu";

export { ErreurAnnulee, ErreurDelai, ErreurIndisponible } from "./pool-rendu";

const CHROMIUM_PAR_DEFAUT = "/opt/pw-browsers/chromium";
const DELAI_MS = 30_000;

/** Adresse interne de l'application, telle que le navigateur sans tête la joint (jamais l'adresse publique). */
const urlInterne = () => process.env.APP_URL_INTERNE || `http://127.0.0.1:${process.env.PORT ?? 3000}`;

function cheminChromium(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  return existsSync(CHROMIUM_PAR_DEFAUT) ? CHROMIUM_PAR_DEFAUT : undefined; // sinon : navigateur installé par Playwright
}

const pool = creerPool<Page>({
  delaiMs: DELAI_MS,
  lancer: async () => {
    const b = await chromium.launch({ executablePath: cheminChromium(), args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: DELAI_MS });
    return {
      nouvellePage: () => b.newPage({ locale: "fr-FR", timezoneId: "Europe/Paris" }),
      fermer: () => b.close(),
      surDeconnexion: (rappel) => void b.on("disconnected", rappel),
    };
  },
});

/**
 * PDF A4 (portrait) des imputations d'un dossier de l'agence. Chromium charge la page d'impression avec un jeton
 * interne à usage unique (60 s) ; la mise en page (marges, numéros de page, pied de page) vient du CSS de cette page.
 * Lève NonTrouve si le dossier n'appartient pas à l'agence, ErreurIndisponible si trop de générations sont en cours,
 * ErreurDelai au-delà de 30 s (lancement du navigateur compris), ErreurAnnulee si `signal` est interrompu.
 */
export async function genererPdf(agenceId: string, dossierId: string, signal?: AbortSignal): Promise<Buffer> {
  if (!(await prisma.dossier.findFirst({ where: { id: dossierId, agenceId }, select: { id: true } }))) throw new NonTrouve("Dossier introuvable");
  return pool.rendre(async (page) => {
    const jeton = await creerJetonImpression(agenceId, dossierId);
    const url = `${urlInterne()}/dossiers/${encodeURIComponent(dossierId)}/imprimer?jeton=${encodeURIComponent(jeton)}`;
    page.setDefaultTimeout(DELAI_MS);
    const reponse = await page.goto(url, { waitUntil: "networkidle", timeout: DELAI_MS });
    if (!reponse?.ok()) throw new Error(`Page d'impression indisponible (HTTP ${reponse?.status() ?? "?"}).`);
    // La page signale qu'elle est prête (polices et photos chargées, photos illisibles retirées).
    await page.waitForFunction(() => document.documentElement.dataset.impressionPrete === "1", undefined, { timeout: DELAI_MS });
    await page.emulateMedia({ media: "print" });
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true }));
  }, signal);
}
