import type { Page } from "@playwright/test";
import { prisma } from "@/src/db";
import { StockageLocal } from "@/src/stockage/stockage";
import { CSP_DOCUMENT, CSP_IMAGE } from "@/src/config/entetes-fichiers";
import { test, expect } from "./fixtures";

/** Directives de la CSP, indexées par nom. */
function directives(csp: string): Record<string, string[]> {
  return Object.fromEntries(csp.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
    const [nom, ...valeurs] = d.split(/\s+/);
    return [nom, valeurs];
  }));
}

/** Collecte les violations de CSP (événement navigateur) et les erreurs de console. */
async function surveiller(page: Page) {
  const problemes: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problemes.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problemes.push(`erreur: ${e.message}`));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return problemes;
}

test.describe("En-têtes de sécurité", () => {
  test("toutes les réponses portent CSP stricte à nonce, HSTS, X-Frame-Options, Referrer-Policy…", async ({ playwright, baseURL }) => {
    const anonyme = await playwright.request.newContext({ baseURL });
    const rep = await anonyme.get("/connexion");
    const h = rep.headers();
    const csp = directives(h["content-security-policy"]);
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["script-src"]).toEqual(expect.arrayContaining(["'self'", "'strict-dynamic'"]));
    expect(csp["script-src"].some((v) => /^'nonce-[A-Za-z0-9+/=_-]{16,}'$/.test(v))).toBe(true);
    expect(csp["script-src"]).not.toContain("'unsafe-inline'");
    expect(csp["script-src"]).not.toContain("'unsafe-eval'");
    expect(csp["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp["img-src"]).toEqual(["'self'", "data:", "blob:"]);
    expect(csp["font-src"]).toEqual(["'self'"]);
    expect(csp["connect-src"]).toEqual(["'self'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["base-uri"]).toEqual(["'self'"]);
    expect(csp["form-action"]).toEqual(["'self'"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(h["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("same-origin");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["permissions-policy"]).toContain("camera=()");

    // Le nonce change à chaque requête et figure dans les balises <script> de la page.
    const autre = await anonyme.get("/connexion");
    const nonce = (c: string) => c.match(/'nonce-([^']+)'/)![1];
    expect(nonce(autre.headers()["content-security-policy"])).not.toBe(nonce(h["content-security-policy"]));
    expect(await rep.text()).toContain(`nonce="${nonce(h["content-security-policy"])}"`);

    // Pages API et ressources statiques : au moins les en-têtes fixes.
    const api = await anonyme.get("/api/dossiers/x/etat");
    expect(api.headers()["x-frame-options"]).toBe("DENY");
    expect(api.headers()["x-content-type-options"]).toBe("nosniff");
    await anonyme.dispose();
  });

  test("aucune violation de CSP ni erreur de console : accueil, dossier, page d'impression", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const problemes = await surveiller(page);
    for (const url of ["/", `/dossiers/${d.id}`, "/dossiers/nouveau", "/parametres", `/dossiers/${d.id}/imprimer`]) {
      const rep = await page.goto(url);
      expect(rep?.headers()["content-security-policy"], url).toBeTruthy();
      await page.waitForLoadState("networkidle");
    }
    // Hydratation effective (un script bloqué la ferait échouer) : on interagit avec le dossier.
    await page.goto(`/dossiers/${d.id}`);
    await page.getByRole("button", { name: "Valider le dossier" }).click();
    await expect(page.getByTestId("statut")).toHaveText("Validé");
    expect(problemes).toEqual([]);
  });

  test("fichiers déposés : CSP restrictive et nosniff (image : tout interdit ; document : scripts interdits, lecteur PDF préservé)", async ({ page, agence }) => {
    const d = await agence.semerDetaille();
    const photo = await prisma.photo.findFirstOrThrow({ where: { dossierId: d.id } });
    const rep = await page.request.get(`/api/fichiers/${photo.id}`);
    expect(rep.status()).toBe(200);
    expect(rep.headers()["content-security-policy"]).toBe(CSP_IMAGE);
    expect(rep.headers()["content-security-policy"]).toContain("default-src 'none'");
    expect(rep.headers()["x-content-type-options"]).toBe("nosniff");

    const cle = `agences/${agence.id}/dossiers/${d.id}/securite.pdf`;
    await new StockageLocal("./.donnees-e2e").ecrire(cle, Buffer.from("%PDF-1.4\n%%EOF\n"));
    const doc = await prisma.document.create({ data: { dossierId: d.id, type: "ENTREE", nomFichier: "securite.pdf", cle, mime: "application/pdf", taille: 15 } });
    const repDoc = await page.request.get(`/api/fichiers/${doc.id}`);
    expect(repDoc.status()).toBe(200);
    expect(repDoc.headers()["content-security-policy"]).toBe(CSP_DOCUMENT);
    expect(repDoc.headers()["content-type"]).toBe("application/pdf");
    expect(repDoc.headers()["x-content-type-options"]).toBe("nosniff");
  });
});
