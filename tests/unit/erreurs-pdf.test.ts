import { messageSansJeton } from "@/src/export/erreurs";

describe("messageSansJeton", () => {
  it("retire la chaîne de requête (jeton) d'une erreur Playwright", () => {
    const e = new Error('page.goto: Timeout 30000ms exceeded.\nCall log:\n  - navigating to "http://127.0.0.1:3000/dossiers/abc/imprimer?jeton=SECRET_TOKEN_123", waiting until "networkidle"');
    const m = messageSansJeton(e);
    expect(m).not.toContain("SECRET_TOKEN_123");
    expect(m).not.toContain("jeton=");
    expect(m).toContain("http://127.0.0.1:3000/dossiers/abc/imprimer?…");
    expect(m).toContain("Timeout 30000ms exceeded");
  });

  it("retire aussi un jeton ou une signature hors URL, et accepte une valeur non-Error", () => {
    expect(messageSansJeton("echec jeton=AAA&x=1")).not.toContain("AAA");
    expect(messageSansJeton("sig=deadbeef")).not.toContain("deadbeef");
    expect(messageSansJeton(42)).toBe("42");
  });
});
