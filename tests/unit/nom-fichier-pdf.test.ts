import { contentDispositionPdf, nomFichierPdf } from "@/src/export/nom-fichier";

describe("nomFichierPdf", () => {
  const date = new Date("2026-12-09T23:30:00Z"); // 10 décembre à Paris (UTC+1)

  it("Chiffrage-<adresse>-<date>.pdf, adresse en ASCII, date du jour à Paris", () => {
    expect(nomFichierPdf("12 rue des Lilas, 44000 Nantes", date)).toBe("Chiffrage-12-rue-des-Lilas-44000-Nantes-2026-12-10.pdf");
  });

  it("retire les accents et remplace tout caractère non alphanumérique par un tiret", () => {
    expect(nomFichierPdf("  Résidence « Étoile » / bât. B — Ça va ?  ", date)).toBe("Chiffrage-Residence-Etoile-bat-B-Ca-va-2026-12-10.pdf");
  });

  it("limite l'adresse à 60 caractères", () => {
    const nom = nomFichierPdf("a".repeat(200), date);
    expect(nom).toBe(`Chiffrage-${"a".repeat(60)}-2026-12-10.pdf`);
  });

  it("adresse absente ou sans caractère exploitable : « dossier »", () => {
    expect(nomFichierPdf(null, date)).toBe("Chiffrage-dossier-2026-12-10.pdf");
    expect(nomFichierPdf("???", date)).toBe("Chiffrage-dossier-2026-12-10.pdf");
  });
});

describe("contentDispositionPdf", () => {
  it("fournit filename et filename* (UTF-8)", () => {
    const h = contentDispositionPdf("Chiffrage-x-2026-12-10.pdf");
    expect(h).toBe(`attachment; filename="Chiffrage-x-2026-12-10.pdf"; filename*=UTF-8''Chiffrage-x-2026-12-10.pdf`);
  });
});
