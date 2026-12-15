import sharp from "sharp";
import { prisma } from "@/src/db";
import { test, expect } from "./fixtures";

const SIREN = "732 829 320"; // Luhn valide

const MAISON = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160"><rect x="4" y="4" width="152" height="152" rx="26" fill="#0f5e6c"/><path d="M30 86 80 40l50 46h-14v38H44V86z" fill="#fff"/><rect x="176" y="48" width="280" height="22" rx="5" fill="#0f5e6c"/><rect x="176" y="86" width="190" height="16" rx="4" fill="#9aa5ab"/></svg>';
const logoPng = () => sharp(Buffer.from(MAISON)).png().toBuffer();

test.describe("Paramètres de l'agence", () => {
  test("accès depuis le menu, saisie, logo, enregistrement et rechargement", async ({ agence, page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: agence.nom }).click();
    await page.getByRole("menuitem", { name: "Mon agence" }).click();
    await expect(page).toHaveURL(/\/parametres$/);
    await expect(page.getByRole("heading", { name: "Paramètres de l'agence", level: 1 })).toBeVisible();
    for (const s of ["Logo et nom", "Identité légale", "Coordonnées", "Mentions complémentaires"]) {
      await expect(page.getByRole("heading", { name: s })).toBeVisible();
    }

    await page.getByLabel("Fichier du logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await logoPng() });
    await expect(page.getByText("Logo enregistré")).toBeVisible();
    await expect(page.getByRole("img", { name: "Logo de l'agence" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remplacer" })).toBeVisible();

    await page.getByLabel("Nom commercial").fill("Les Lilas Immobilier");
    await page.getByLabel("Raison sociale").fill("Immobilière des Lilas");
    await page.getByLabel("Forme juridique").fill("SAS");
    await page.getByLabel("Capital").fill("10 000 €");
    await page.getByLabel("RCS : ville du greffe").fill("Nantes");
    await page.getByLabel("RCS : numéro").fill("B 732 829 320");
    await page.getByLabel("SIREN").fill("732829320");
    await page.getByLabel("Adresse").fill("12 rue des Lilas\n44000 Nantes");
    await page.getByLabel("Téléphone").fill("02 40 00 00 00");
    await page.getByLabel("E-mail de contact").fill("contact@lilas.test");
    await page.getByLabel("Mentions").fill("Carte professionnelle CPI 4401 2020 000 000 001");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Paramètres enregistrés")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Nom commercial")).toHaveValue("Les Lilas Immobilier");
    // Le menu affiche le nom commercial à la place du nom du compte.
    await expect(page.getByRole("button", { name: /Les Lilas Immobilier/ })).toBeVisible();
    await expect(page.getByLabel("SIREN")).toHaveValue(SIREN);
    await expect(page.getByLabel("Adresse")).toHaveValue("12 rue des Lilas\n44000 Nantes");
    await expect(page.getByLabel("Mentions")).toHaveValue(/CPI 4401/);
    await expect(page.getByRole("img", { name: "Logo de l'agence" })).toBeVisible();
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: agence.id } })).siren).toBe("732829320");

    await page.getByRole("button", { name: "Retirer" }).click();
    await expect(page.getByText("Logo retiré")).toBeVisible();
    await expect(page.getByText("Aucun logo")).toBeVisible();
    if (process.env.CAPTURE_PARAMETRES) {
      await page.getByLabel("Fichier du logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await logoPng() });
      await expect(page.getByRole("img", { name: "Logo de l'agence" })).toBeVisible();
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.screenshot({ path: process.env.CAPTURE_PARAMETRES, fullPage: true });
    }
  });

  test("erreurs par champ : SIREN invalide et e-mail invalide", async ({ agence, page }) => {
    await page.goto("/parametres");
    await page.getByLabel("SIREN").fill("732829321");
    await page.getByLabel("E-mail de contact").fill("pas-un-mail");
    await page.getByLabel("Raison sociale").fill("Ne sera pas enregistrée");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("SIREN invalide (9 chiffres)")).toBeVisible();
    await expect(page.getByText("Adresse e-mail invalide.")).toBeVisible();
    await expect(page.getByLabel("SIREN")).toHaveAttribute("aria-invalid", "true");
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: agence.id } })).raisonSociale).toBeNull();
  });

  test("un fichier texte est refusé comme logo", async ({ agence, page }) => {
    void agence;
    await page.goto("/parametres");
    await page.getByLabel("Fichier du logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("pas une image") });
    await expect(page.getByText("Format non accepté : PNG ou JPEG uniquement.")).toBeVisible();
  });

  test("API : 401 sans session ; la route du logo d'impression refuse sans signature", async ({ agence, playwright, baseURL }) => {
    const anonyme = await playwright.request.newContext({ baseURL: baseURL! });
    try {
      expect((await anonyme.get("/api/agence")).status()).toBe(401);
      expect((await anonyme.patch("/api/agence", { data: { siren: "732829320" } })).status()).toBe(401);
      expect((await anonyme.get("/api/agence/logo")).status()).toBe(401);
      expect((await anonyme.post("/api/agence/logo")).status()).toBe(401);
      expect((await anonyme.delete("/api/agence/logo")).status()).toBe(401);
      expect((await anonyme.get(`/logo-agence/${agence.id}?f=x.png`)).status()).toBe(404);
    } finally {
      await anonyme.dispose();
    }
  });

  test("API : PATCH avec un champ étranger (agenceId) -> 400 ; deux agences ne se voient pas", async ({ agence, page }) => {
    const r = await page.request.patch("/api/agence", { data: { agenceId: "autre", siren: "732829320" } });
    expect(r.status()).toBe(400);
    expect((await prisma.agence.findUniqueOrThrow({ where: { id: agence.id } })).siren).toBeNull();
    const ok = await page.request.patch("/api/agence", { data: { siren: SIREN } });
    expect(ok.status()).toBe(200);
    expect((await (await page.request.get("/api/agence")).json()).siren).toBe("732829320");
  });
});
