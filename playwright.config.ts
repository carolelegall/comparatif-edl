import { defineConfig, devices } from "@playwright/test";

import { PORT_SMTP_E2E } from "./tests/e2e/mails";

const PORT = 3100;
const APP_SECRET = "secret-de-test-e2e-0123456789abcdef0123456789";
const DATABASE_URL = "postgresql://edl:edl@localhost:5432/edl_e2e";

// Les workers de test (fixtures, seed) et le serveur partagent la même base e2e.
process.env.DATABASE_URL = DATABASE_URL;
// genererPdf (appelé depuis les tests) rappelle le serveur e2e.
process.env.APP_SECRET = APP_SECRET; // les tests signent des adresses de photos comme le serveur
process.env.APP_URL_INTERNE = `http://127.0.0.1:${PORT}`;

/**
 * Le serveur est lancé en production (`next build` + `next start`) : plus proche du réel.
 * Conséquence : MAIL_TRANSPORT=memoire est interdit ; les courriels partent donc par SMTP vers un serveur local
 * de capture (globalSetup.ts). Seul parcours-complet.spec.ts se connecte par l'interface ; les autres tests
 * ouvrent la session directement en base (voir tests/e2e/fixtures.ts).
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/globalSetup.ts",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    ...devices["Desktop Chrome"],
    // Navigateurs préinstallés dans l'environnement (version différente de celle attendue par @playwright/test).
    launchOptions: { executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" },
  },
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/connexion`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      DATABASE_URL,
      IA_FAUSSE: "1",
      INSCRIPTION_OUVERTE: "1",
      APP_SECRET,
      // Connexion réelle : le code part par SMTP vers le serveur de capture démarré dans globalSetup.ts.
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(PORT_SMTP_E2E),
      SMTP_FROM: "no-reply@e2e.test",
      STOCKAGE: "local",
      STOCKAGE_DIR: "./.donnees-e2e",
      APP_URL_INTERNE: `http://127.0.0.1:${PORT}`, // le PDF est généré par un Chromium qui rappelle le serveur
      CHROMIUM_PATH: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium",
    },
  },
});
