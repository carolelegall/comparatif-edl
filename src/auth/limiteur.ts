/**
 * Limiteur en mémoire, par processus : suffisant pour la phase de test (une seule instance).
 * À remplacer par un stockage partagé (base ou Redis) avant une exploitation multi-instances.
 * Compte chaque appel (réussi ou non) dans la fenêtre ; renvoie false une fois `max` dépassé.
 */
const compteurs = new Map<string, { n: number; debut: number }>();
/** Plafond de clés : au-delà, la plus ancienne (ordre d'insertion de la Map) est évincée, en O(1). */
export const MAX_CLES = 10_000;

export function limiter(cle: string, max: number, fenetreMs: number): boolean {
  const maintenant = Date.now();
  const c = compteurs.get(cle);
  if (!c || maintenant - c.debut >= fenetreMs) {
    compteurs.delete(cle); // ré-insertion en fin de Map
    if (compteurs.size >= MAX_CLES) compteurs.delete(compteurs.keys().next().value as string);
    compteurs.set(cle, { n: 1, debut: maintenant });
    return true;
  }
  c.n += 1;
  return c.n <= max;
}

export function reinitialiserLimite(cle: string): void {
  compteurs.delete(cle);
}

export function reinitialiserLimiteurs(): void {
  compteurs.clear();
}

export const nombreDeCles = (): number => compteurs.size;
