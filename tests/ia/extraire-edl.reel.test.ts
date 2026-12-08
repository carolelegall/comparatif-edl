import { readFileSync } from "node:fs";
import path from "node:path";
import { clientIA } from "@/src/ia/client";
import { extraireEdl } from "@/src/ia/extraire-edl";

// Appel réel à l'API : lancé seulement avec IA_TESTS_REELS=1 (et ANTHROPIC_API_KEY).
describe.skipIf(process.env.IA_TESTS_REELS !== "1")("extraireEdl (API réelle)", () => {
  it("lit edl-sortie.pdf", async () => {
    vi.stubEnv("IA_FAUSSE", "");
    const pdf = readFileSync(path.join(import.meta.dirname, "../fixtures/edl-sortie.pdf"));
    const r = await extraireEdl(clientIA(), { pdf, photos: [], role: "SORTIE" });
    expect(r.nouvelleAdresseLocataire).not.toBeNull();
    expect(r.pieces.length).toBeGreaterThanOrEqual(3);
  }, 300_000);
});
