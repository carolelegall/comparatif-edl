import { CorpsTropGros, lireFormulaire } from "@/src/dossiers/lire-depot";
import { nettoyerNomFichier } from "@/src/fichiers/nom";
import { fichierAcceptable, formaterTaille } from "@/src/ui/fichiers-client";

describe("nettoyerNomFichier", () => {
  it("garde le nom de base, retire les caractères de contrôle et tronque à 200", () => {
    expect(nettoyerNomFichier("../../etc/passwd")).toBe("passwd");
    expect(nettoyerNomFichier("C:\\docs\\edl\u0000.pdf")).toBe("edl.pdf");
    expect(nettoyerNomFichier("a\nb\tc.pdf")).toBe("abc.pdf");
    expect(nettoyerNomFichier("x".repeat(300))).toHaveLength(200);
    expect(nettoyerNomFichier("..")).toBe("document");
    expect(nettoyerNomFichier("")).toBe("document");
  });
});

describe("lireFormulaire", () => {
  const form = () => {
    const f = new FormData();
    f.append("depot", "800");
    return new Request("http://x/api", { method: "POST", body: f });
  };
  it("lit un multipart", async () => {
    expect((await lireFormulaire(form())).get("depot")).toBe("800");
  });
  it("refuse au-delà de la limite, en comptant les octets lus", async () => {
    await expect(lireFormulaire(form(), 10)).rejects.toBeInstanceOf(CorpsTropGros);
    const r = new Request("http://x/api", { method: "POST", body: "a".repeat(100), headers: { "content-type": "text/plain" } });
    r.headers.delete("content-length");
    await expect(lireFormulaire(r, 50)).rejects.toBeInstanceOf(CorpsTropGros);
  });
  it("refuse d'emblée d'après Content-Length", async () => {
    const r = new Request("http://x/api", { method: "POST", body: "a", headers: { "content-length": "999" } });
    await expect(lireFormulaire(r, 10)).rejects.toBeInstanceOf(CorpsTropGros);
  });
});

describe("pré-contrôle client", () => {
  it("accepte PDF/JPEG/PNG de moins de 50 Mo, refuse le reste", () => {
    expect(fichierAcceptable({ name: "a.PDF", type: "application/pdf", size: 10 })).toBe(true);
    expect(fichierAcceptable({ name: "a.jpeg", type: "", size: 10 })).toBe(true);
    expect(fichierAcceptable({ name: "a.txt", type: "text/plain", size: 10 })).toBe(false);
    expect(fichierAcceptable({ name: "a.pdf", type: "text/plain", size: 10 })).toBe(false);
    expect(fichierAcceptable({ name: "a.pdf", type: "application/pdf", size: 51 * 1024 * 1024 })).toBe(false);
    expect(fichierAcceptable({ name: "a.pdf", type: "application/pdf", size: 0 })).toBe(false);
  });
  it("formate les tailles", () => {
    expect(formaterTaille(2048)).toBe("2 Ko");
    expect(formaterTaille(3 * 1024 * 1024)).toBe("3 Mo");
  });
});
