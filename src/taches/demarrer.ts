import { prisma } from "@/src/db";
import { MESSAGE_ANALYSE_NON_DEMARREE } from "@/src/domain/statuts";
import { planifierAnalyse } from "./file";

/**
 * Met l'analyse en file ; si la mise en file échoue, le dossier passe en ECHEC (relançable) plutôt que de
 * rester en attente sans tâche. Ne touche pas un dossier dont l'analyse a déjà démarré.
 */
export async function demarrerAnalyse(dossierId: string, planifier: (id: string) => Promise<void> = planifierAnalyse): Promise<void> {
  try {
    await planifier(dossierId);
  } catch (e) {
    await prisma.dossier
      .updateMany({
        where: { id: dossierId, analyse: "EN_ATTENTE" },
        data: { analyse: "ECHEC", erreurAnalyse: MESSAGE_ANALYSE_NON_DEMARREE, analyseEtape: null },
      })
      .catch((err) => console.error("Impossible d'enregistrer l'échec de mise en file", err));
    throw e;
  }
}
