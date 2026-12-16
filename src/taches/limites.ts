/**
 * Durées de l'analyse, réunies ici car elles doivent rester cohérentes entre elles :
 *
 *   TIMEOUT_APPEL_IA  <  BUDGET_ANALYSE  <  EXPIRATION_TACHE  <  DELAI_ANALYSE_PERIMEE
 *
 * - un appel au SDK (3 au plus par analyse : entrée, sortie, comparaison) est coupé après TIMEOUT_APPEL_IA ;
 * - l'analyse entière s'interrompt d'elle-même après BUDGET_ANALYSE (signal annulé), avant que pg-boss
 *   ne considère la tâche comme expirée (sinon il la relancerait pendant qu'elle tourne encore) ;
 * - pg-boss fait échouer puis relance une tâche qui dépasse EXPIRATION_TACHE ;
 * - une analyse « en attente » ou « en cours » n'est déclarée périmée (affichée en échec, relançable, reprenable
 *   par une nouvelle exécution) qu'au-delà de DELAI_ANALYSE_PERIMEE, strictement plus long que l'expiration.
 */
export const TIMEOUT_APPEL_IA_MS = 8 * 60_000;
export const BUDGET_ANALYSE_MS = 28 * 60_000;
export const EXPIRATION_TACHE_S = 30 * 60;
export const DELAI_ANALYSE_PERIMEE_MS = 35 * 60_000;
