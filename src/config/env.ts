/**
 * Lecture des variables d'environnement. Une valeur vide ou faite d'espaces (« IA_MODELE= » dans un .env)
 * compte comme absente : le défaut s'applique, au lieu d'une chaîne vide silencieusement prise pour une valeur.
 */
export function env(nom: string): string | undefined {
  const v = process.env[nom]?.trim();
  return v ? v : undefined;
}

export function envOuDefaut(nom: string, defaut: string): string {
  return env(nom) ?? defaut;
}

/** Entier strictement positif ; absent ou invalide : le défaut. */
export function envEntier(nom: string, defaut: number): number {
  const n = Number(env(nom));
  return Number.isInteger(n) && n > 0 ? n : defaut;
}

/** Interrupteur : actif seulement pour « 1 » ou « true » (insensible à la casse). « 0 », « false », vide : inactif. */
export function envBool(nom: string): boolean {
  const v = env(nom)?.toLowerCase();
  return v === "1" || v === "true";
}

/** Port d'écoute de l'application (PORT, 3000 par défaut). */
export const portApplication = (): number => envEntier("PORT", 3000);

/**
 * Vérifie en production les réglages sans lesquels l'application ne peut pas fonctionner.
 * Retourne la liste des problèmes (français) ; vide si tout est en ordre ou hors production.
 */
export function problemesConfiguration(): string[] {
  if (process.env.NODE_ENV !== "production") return [];
  const p: string[] = [];
  const secret = env("APP_SECRET");
  if (!secret) p.push("APP_SECRET est absent (générez-le avec : openssl rand -base64 48).");
  else if (secret.length < 32) p.push("APP_SECRET est trop court (32 caractères minimum ; openssl rand -base64 48).");
  if (!env("DATABASE_URL")) p.push("DATABASE_URL est absent.");
  if (!env("SMTP_HOST")) p.push("SMTP_HOST est absent : sans serveur d'e-mails, personne ne peut se connecter (code par e-mail).");
  if (!env("SMTP_FROM")) p.push("SMTP_FROM est absent (adresse d'expéditeur, par exemple « Comparatif EDL <no-reply@votre-domaine.fr> »).");
  if (!envBool("IA_FAUSSE") && !env("ANTHROPIC_API_KEY")) p.push("ANTHROPIC_API_KEY est absent (ou mettez IA_FAUSSE=1 pour une démonstration).");
  if (env("MAIL_TRANSPORT") === "memoire") p.push("MAIL_TRANSPORT=memoire est interdit en production.");
  return p;
}

/** À appeler au démarrage (application et travailleur) : en production, arrête le processus avec un message clair. */
export function verifierConfiguration(): void {
  const p = problemesConfiguration();
  if (p.length > 0) throw new Error(`Configuration incomplète ou invalide (fichier .env) :\n - ${p.join("\n - ")}`);
}

/**
 * Inscription en ligne et page de présentation ouvertes au public (INSCRIPTION_OUVERTE=1 dans .env).
 * Fermées par défaut : les visiteurs arrivent sur la connexion ; les administratrices peuvent les prévisualiser.
 */
export const inscriptionOuverte = () => env("INSCRIPTION_OUVERTE") === "1";
