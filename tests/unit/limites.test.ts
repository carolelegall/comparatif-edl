import { DELAI_ANALYSE_PERIMEE_MS as depuisStatuts } from "@/src/domain/statuts";
import { BUDGET_ANALYSE_MS, DELAI_ANALYSE_PERIMEE_MS, EXPIRATION_TACHE_S, TIMEOUT_APPEL_IA_MS } from "@/src/taches/limites";
import { LIMITE_RELANCES_FILE } from "@/src/taches/file";

describe("limites de durée de l'analyse", () => {
  it("appel IA < budget d'analyse < expiration de la tâche < délai de péremption", () => {
    expect(TIMEOUT_APPEL_IA_MS).toBeLessThan(BUDGET_ANALYSE_MS);
    expect(BUDGET_ANALYSE_MS).toBeLessThan(EXPIRATION_TACHE_S * 1000);
    expect(EXPIRATION_TACHE_S * 1000).toBeLessThan(DELAI_ANALYSE_PERIMEE_MS);
  });
  it("le délai de péremption affiché est celui des limites", () => {
    expect(depuisStatuts).toBe(DELAI_ANALYSE_PERIMEE_MS);
  });
  it("la file n'a qu'une relance", () => {
    expect(LIMITE_RELANCES_FILE).toBe(1);
  });
});
