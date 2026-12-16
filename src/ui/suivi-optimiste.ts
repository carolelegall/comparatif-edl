/**
 * Suivi d'une entité modifiée de façon optimiste : on garde la dernière version CONFIRMÉE par le serveur
 * et la liste des modifications en cours d'envoi. L'affichage = version confirmée + modifications en cours.
 * Un échec retire simplement sa modification (retour à la version confirmée) ; une réponse plus ancienne que
 * la version confirmée ne l'écrase jamais. Les numéros de requête croissent à chaque envoi.
 */
export type Suivi<T> = {
  confirme: T;
  /** Numéro de la requête dont la réponse a produit `confirme` (0 = version de départ). */
  seqConfirme: number;
  attente: { id: number; patch: Partial<T> }[];
};

export const creerSuivi = <T>(confirme: T): Suivi<T> => ({ confirme, seqConfirme: 0, attente: [] });

export const afficher = <T>(s: Suivi<T>): T =>
  s.attente.reduce<T>((v, a) => (a.id > s.seqConfirme ? { ...v, ...a.patch } : v), s.confirme);

/** Enregistre une modification envoyée au serveur sous le numéro `id`. */
export const demarrer = <T>(s: Suivi<T>, id: number, patch: Partial<T>): Suivi<T> => ({
  ...s,
  attente: [...s.attente, { id, patch }],
});

/** Le serveur a répondu `serveur` à la requête `id`. */
export function reussir<T>(s: Suivi<T>, id: number, serveur: T): Suivi<T> {
  const attente = s.attente.filter((a) => a.id !== id);
  return id > s.seqConfirme ? { confirme: serveur, seqConfirme: id, attente } : { ...s, attente };
}

/** La requête `id` a échoué : sa modification disparaît, on revient à la version confirmée. */
export const echouer = <T>(s: Suivi<T>, id: number): Suivi<T> => ({ ...s, attente: s.attente.filter((a) => a.id !== id) });

/** Version confirmée obtenue autrement (photos, devis, recalcul d'en-tête) : elle devient la référence. */
export const imposer = <T>(s: Suivi<T>, id: number, serveur: T): Suivi<T> => reussir({ ...s, attente: s.attente }, id, serveur);
