/**
 * Limiteur en mémoire, par processus : suffisant pour la phase de test (une seule instance).
 * À remplacer par un stockage partagé (base ou Redis) avant une exploitation multi-instances.
 * Compte chaque appel (réussi ou non) dans la fenêtre ; renvoie false une fois `max` dépassé.
 */
const compteurs = new Map<string, { n: number; debut: number }>();

export function limiter(cle: string, max: number, fenetreMs: number): boolean {
  const maintenant = Date.now();
  if (compteurs.size > 10_000) {
    for (const [k, v] of compteurs) if (maintenant - v.debut >= fenetreMs) compteurs.delete(k);
  }
  const c = compteurs.get(cle);
  if (!c || maintenant - c.debut >= fenetreMs) {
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
