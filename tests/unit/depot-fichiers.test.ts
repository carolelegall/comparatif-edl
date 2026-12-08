import { nettoyerNomFichier } from "@/src/fichiers/nom";
import { fichierAcceptable, formaterTaille, MSG_TROP_VOLUMINEUX, refusFichier } from "@/src/ui/fichiers-client";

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

describe("pré-contrôle client", () => {
  it("accepte PDF/JPEG/PNG de moins de 50 Mo, refuse le reste", () => {
    expect(fichierAcceptable({ name: "a.PDF", type: "application/pdf", size: 10 })).toBe(true);
    expect(fichierAcceptable({ name: "a.jpeg", type: "", size: 10 })).toBe(true);
    expect(fichierAcceptable({ name: "a.txt", type: "text/plain", size: 10 })).toBe(false);
    expect(fichierAcceptable({ name: "a.pdf", type: "text/plain", size: 10 })).toBe(false);
    expect(fichierAcceptable({ name: "a.pdf", type: "application/pdf", size: 0 })).toBe(false);
  });
  it("distingue mauvais format et fichier trop volumineux", () => {
    expect(refusFichier({ name: "a.txt", type: "text/plain", size: 10 })).toBe("Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum");
    expect(refusFichier({ name: "a.pdf", type: "application/pdf", size: 51 * 1024 * 1024 })).toBe(MSG_TROP_VOLUMINEUX);
    expect(MSG_TROP_VOLUMINEUX).toBe(
      "Fichier trop volumineux (plus de 50 Mo). Découpez le PDF en plusieurs parties : vous pouvez déposer jusqu'à 10 fichiers par zone.",
    );
  });
  it("formate les tailles", () => {
    expect(formaterTaille(2048)).toBe("2 Ko");
    expect(formaterTaille(3 * 1024 * 1024)).toBe("3 Mo");
  });
});
