import { verifierFichier } from "@/src/fichiers/verifier";

const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(100)]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

describe("verifierFichier", () => {
  it("accepte PDF, JPEG et PNG d'après les octets", () => {
    expect(verifierFichier(pdf)).toEqual({ ok: true, mime: "application/pdf" });
    expect(verifierFichier(jpeg)).toEqual({ ok: true, mime: "image/jpeg" });
    expect(verifierFichier(png)).toEqual({ ok: true, mime: "image/png" });
  });
  it("refuse un exécutable (MZ) renommé en .pdf", () => {
    expect(verifierFichier(Buffer.concat([Buffer.from("MZ"), Buffer.alloc(100)]))).toEqual({ ok: false, raison: "TYPE" });
  });
  it("refuse un fichier vide ou trop court", () => {
    expect(verifierFichier(Buffer.alloc(0))).toEqual({ ok: false, raison: "TYPE" });
    expect(verifierFichier(Buffer.from([0xff, 0xd8]))).toEqual({ ok: false, raison: "TYPE" });
  });
  it("refuse 51 Mo (TAILLE) et accepte exactement 50 Mo", () => {
    const limite = 50 * 1024 * 1024;
    const gros = Buffer.alloc(51 * 1024 * 1024);
    pdf.copy(gros);
    expect(verifierFichier(gros)).toEqual({ ok: false, raison: "TAILLE" });
    const juste = Buffer.alloc(limite);
    pdf.copy(juste);
    expect(verifierFichier(juste)).toEqual({ ok: true, mime: "application/pdf" });
  });
  it("contrôle la taille avant le type", () => {
    expect(verifierFichier(Buffer.alloc(51 * 1024 * 1024))).toEqual({ ok: false, raison: "TAILLE" });
  });
});
