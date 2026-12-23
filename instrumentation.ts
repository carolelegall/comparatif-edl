/** Exécuté une fois au démarrage du serveur Next : en production, refuse de démarrer avec une configuration incomplète. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { verifierConfiguration } = await import("@/src/config/env");
  verifierConfiguration();
}
