import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env, envBool, envEntier, envOuDefaut, portApplication, problemesConfiguration } from "@/src/config/env";
import { clientIA, ClientClaude, FauxClientIA } from "@/src/ia/client";

beforeEach(() => vi.unstubAllEnvs());
afterEach(() => vi.unstubAllEnvs());

describe("lecture de l'environnement", () => {
  it("vide ou espaces = absent", () => {
    vi.stubEnv("X_TEST", "");
    expect(env("X_TEST")).toBeUndefined();
    vi.stubEnv("X_TEST", "   ");
    expect(envOuDefaut("X_TEST", "défaut")).toBe("défaut");
    vi.stubEnv("X_TEST", " valeur ");
    expect(envOuDefaut("X_TEST", "défaut")).toBe("valeur");
  });
  it("entier : invalide, nul ou négatif -> défaut", () => {
    for (const v of ["", "abc", "0", "-5", "1.5"]) {
      vi.stubEnv("X_TEST", v);
      expect(envEntier("X_TEST", 587)).toBe(587);
    }
    vi.stubEnv("X_TEST", "2525");
    expect(envEntier("X_TEST", 587)).toBe(2525);
    vi.stubEnv("PORT", "");
    expect(portApplication()).toBe(3000);
  });
  it("interrupteur : seulement 1 / true", () => {
    for (const v of ["1", "true", "TRUE", " 1 "]) { vi.stubEnv("X_TEST", v); expect(envBool("X_TEST")).toBe(true); }
    for (const v of ["", "0", "false", "non", "2", "oui"]) { vi.stubEnv("X_TEST", v); expect(envBool("X_TEST")).toBe(false); }
  });
  it("IA_FAUSSE=0 ou false : le vrai client est utilisé", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "cle-de-test");
    for (const v of ["0", "false", ""]) {
      vi.stubEnv("IA_FAUSSE", v);
      expect(clientIA()).toBeInstanceOf(ClientClaude);
    }
    vi.stubEnv("IA_FAUSSE", "1");
    expect(clientIA()).toBeInstanceOf(FauxClientIA);
  });
});

describe("problemesConfiguration", () => {
  const complet = () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_SECRET", "a".repeat(40));
    vi.stubEnv("DATABASE_URL", "postgresql://x");
    vi.stubEnv("SMTP_HOST", "smtp.example.test");
    vi.stubEnv("SMTP_FROM", "EDL <no-reply@example.test>");
    vi.stubEnv("ANTHROPIC_API_KEY", "cle");
    vi.stubEnv("IA_FAUSSE", "");
    vi.stubEnv("MAIL_TRANSPORT", "");
  };
  it("rien à signaler hors production", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_SECRET", "");
    expect(problemesConfiguration()).toEqual([]);
  });
  it("configuration complète : aucun problème", () => {
    complet();
    expect(problemesConfiguration()).toEqual([]);
  });
  it("liste chaque variable manquante, vides comprises", () => {
    complet();
    for (const nom of ["APP_SECRET", "DATABASE_URL", "SMTP_HOST", "SMTP_FROM", "ANTHROPIC_API_KEY"]) vi.stubEnv(nom, "  ");
    const p = problemesConfiguration().join("\n");
    for (const nom of ["APP_SECRET", "DATABASE_URL", "SMTP_HOST", "SMTP_FROM", "ANTHROPIC_API_KEY"]) expect(p).toContain(nom);
  });
  it("APP_SECRET trop court ; clé API inutile avec IA_FAUSSE=1 ; IA_FAUSSE=0 ne l'exempte pas", () => {
    complet();
    vi.stubEnv("APP_SECRET", "court");
    expect(problemesConfiguration().join()).toContain("trop court");
    complet();
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("IA_FAUSSE", "0");
    expect(problemesConfiguration().join()).toContain("ANTHROPIC_API_KEY");
    vi.stubEnv("IA_FAUSSE", "1");
    expect(problemesConfiguration()).toEqual([]);
  });
});
