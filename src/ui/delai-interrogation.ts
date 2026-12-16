const INTERVALLE_MS = 3000;
const INTERVALLE_MAX_MS = 30_000;
/** Délai avant la prochaine interrogation : 3 s, puis doublé à chaque échec consécutif (plafonné à 30 s). */
export const delaiInterrogation = (echecsConsecutifs: number) => Math.min(INTERVALLE_MS * 2 ** echecsConsecutifs, INTERVALLE_MAX_MS);
