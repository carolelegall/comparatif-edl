import { readFileSync } from "node:fs";
import path from "node:path";
import { clientIA } from "@/src/ia/client";
import { extraireEdl } from "@/src/ia/extraire-edl";
import { extrairePhotosPdf } from "@/src/fichiers/images-pdf";

// Appel réel à l'API : lancé seulement avec IA_TESTS_REELS=1 (et ANTHROPIC_API_KEY).
describe.skipIf(process.env.IA_TESTS_REELS !== "1")("extraireEdl (API réelle)", () => {
  it("lit edl-sortie.pdf et rattache des photos", async () => {
    vi.stubEnv("IA_FAUSSE", "");
    const pdf = readFileSync(path.join(import.meta.dirname, "../fixtures/edl-sortie.pdf"));
    const { photos } = await extrairePhotosPdf(pdf);
    const refs = photos.map((p, i) => ({ ref: `S${i + 1}`, page: p.page, jpeg: p.data }));
    const r = await extraireEdl(clientIA(), { pdf, photos: refs, role: "SORTIE" });
    expect(r.nouvelleAdresseLocataire).not.toBeNull();
    expect(r.pieces.length).toBeGreaterThanOrEqual(3);
    const utilisees = r.pieces.flatMap((p) => p.elements.flatMap((e) => e.photoRefs));
    expect(utilisees.length).toBeGreaterThan(0);
    expect(utilisees.every((x) => refs.some((p) => p.ref === x))).toBe(true);
  }, 300_000);
});
