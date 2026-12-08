import { etatAnalyseEffectif } from "@/src/domain/statuts";

const maintenant = new Date("2026-12-09T12:00:00Z");
const il_y_a = (min: number) => new Date(maintenant.getTime() - min * 60_000);

describe("etatAnalyseEffectif", () => {
  it("EN_COURS récent : inchangé", () => {
    expect(etatAnalyseEffectif({ analyse: "EN_COURS", erreurAnalyse: null, analyseDebutLe: il_y_a(5) }, maintenant)).toEqual({ analyse: "EN_COURS", erreurAnalyse: null });
  });
  it("EN_COURS depuis plus de 15 min : ECHEC interrompue", () => {
    expect(etatAnalyseEffectif({ analyse: "EN_COURS", erreurAnalyse: null, analyseDebutLe: il_y_a(20) }, maintenant)).toEqual({
      analyse: "ECHEC",
      erreurAnalyse: "L'analyse a été interrompue. Relancez-la.",
    });
  });
  it("EN_COURS sans date de début : interrompue", () => {
    expect(etatAnalyseEffectif({ analyse: "EN_COURS", erreurAnalyse: null, analyseDebutLe: null }, maintenant).analyse).toBe("ECHEC");
  });
  it("autres états : inchangés", () => {
    expect(etatAnalyseEffectif({ analyse: "ECHEC", erreurAnalyse: "x", analyseDebutLe: il_y_a(99) }, maintenant)).toEqual({ analyse: "ECHEC", erreurAnalyse: "x" });
    expect(etatAnalyseEffectif({ analyse: "TERMINEE", erreurAnalyse: null, analyseDebutLe: il_y_a(99) }, maintenant).analyse).toBe("TERMINEE");
  });
  it("EN_ATTENTE : récent ou sans date de demande inchangé, au-delà de 15 min ECHEC « n'a pas pu démarrer »", () => {
    const base = { analyse: "EN_ATTENTE" as const, erreurAnalyse: null, analyseDebutLe: null };
    expect(etatAnalyseEffectif({ ...base, analyseDemandeeLe: il_y_a(5) }, maintenant).analyse).toBe("EN_ATTENTE");
    expect(etatAnalyseEffectif({ ...base, analyseDemandeeLe: null }, maintenant).analyse).toBe("EN_ATTENTE");
    expect(etatAnalyseEffectif({ ...base, analyseDemandeeLe: il_y_a(20) }, maintenant)).toEqual({
      analyse: "ECHEC",
      erreurAnalyse: "L'analyse n'a pas pu démarrer. Relancez-la.",
    });
  });
});
