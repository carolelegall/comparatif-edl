import { env, portApplication } from "@/src/config/env";
import { existsSync } from "node:fs";
import { chromium, type Browser, type Page } from "playwright-core";
import { prisma } from "@/src/db";
import { NonTrouve } from "@/src/dossiers/depot";
import { creerJetonImpression } from "./jeton-impression";
import { creerPool } from "./pool-rendu";

export { ErreurAnnulee, ErreurDelai, ErreurIndisponible } from "./pool-rendu";

const CHROMIUM_PAR_DEFAUT = "/opt/pw-browsers/chromium";
const DELAI_MS = 30_000;

/** Adresse interne de l'application, telle que le navigateur sans tête la joint (jamais l'adresse publique). */
const urlInterne = () => env("APP_URL_INTERNE") ?? `http://127.0.0.1:${portApplication()}`;

function cheminChromium(): string | undefined {
  const chemin = env("CHROMIUM_PATH");
  if (chemin) return chemin;
  return existsSync(CHROMIUM_PAR_DEFAUT) ? CHROMIUM_PAR_DEFAUT : undefined; // sinon : navigateur installé par Playwright
}

const pool = creerPool<Page>({
  delaiMs: DELAI_MS,
  lancer: async () => {
    // launchServer + connect : le processus du navigateur est à nous, on peut le tuer (SIGKILL) s'il ne répond plus.
    const serveur = await chromium.launchServer({ host: "127.0.0.1", executablePath: cheminChromium(), args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: DELAI_MS });
    let b: Browser;
    try {
      b = await chromium.connect(serveur.wsEndpoint(), { timeout: DELAI_MS });
    } catch (e) {
      serveur.process().kill("SIGKILL");
      throw e;
    }
    return {
      nouvellePage: () => b.newPage({ locale: "fr-FR", timezoneId: "Europe/Paris" }),
      tuer: () => void serveur.process().kill("SIGKILL"),
      surDeconnexion: (rappel) => void b.on("disconnected", rappel),
    };
  },
});

/**
 * PDF A4 (portrait) d'un dossier de l'agence : imputations, ou points de sécurité pour le propriétaire (`sorte`). Chromium charge la page d'impression avec un jeton
 * interne à usage unique (60 s) ; la mise en page (marges, numéros de page, pied de page) vient du CSS de cette page.
 * Lève NonTrouve si le dossier n'appartient pas à l'agence, ErreurIndisponible si trop de générations sont en cours,
 * ErreurDelai au-delà de 30 s (lancement du navigateur compris), ErreurAnnulee si `signal` est interrompu.
 */
export type DocumentPdf = "imputations" | "securite";

export async function genererPdf(agenceId: string, dossierId: string, signal?: AbortSignal, sorte: DocumentPdf = "imputations"): Promise<Buffer> {
  if (!(await prisma.dossier.findFirst({ where: { id: dossierId, agenceId }, select: { id: true } }))) throw new NonTrouve("Dossier introuvable");
  return pool.rendre(async (page, jeton) => {
    const url = `${urlInterne()}/dossiers/${encodeURIComponent(dossierId)}/imprimer?${sorte === "securite" ? "document=securite&" : ""}jeton=${encodeURIComponent(jeton)}`;
    page.setDefaultTimeout(DELAI_MS);
    // Défense en profondeur : la page ne peut joindre que l'application elle-même (jamais un hôte tiers ou interne).
    const origine = new URL(urlInterne()).origin;
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      return u.origin === origine || u.protocol === "data:" || u.protocol === "blob:" ? route.continue() : route.abort("blockedbyclient");
    });
    const reponse = await page.goto(url, { waitUntil: "networkidle", timeout: DELAI_MS });
    if (!reponse?.ok()) throw new Error(`Page d'impression indisponible (HTTP ${reponse?.status() ?? "?"}).`);
    // La page signale qu'elle est prête (polices et photos chargées, photos illisibles retirées).
    await page.waitForFunction(() => document.documentElement.dataset.impressionPrete === "1", undefined, { timeout: DELAI_MS });
    await page.emulateMedia({ media: "print" });
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true }));
  }, signal, () => creerJetonImpression(agenceId, dossierId)); // jeton créé juste avant le rendu, hors délai du navigateur
}
