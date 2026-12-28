import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Courriels capturés par le serveur SMTP local du harnais e2e (voir globalSetup.ts).
 * Le serveur vit dans le processus de globalSetup, les tests dans un autre : on passe par un fichier (une ligne JSON par message).
 */
export const PORT_SMTP_E2E = Number(process.env.E2E_SMTP_PORT ?? 3125);
export const FICHIER_MAILS = path.resolve("test-results", "mails-e2e.jsonl");

export type MailCapture = { a: string[]; brut: string };

export function viderMailsCaptures(): void {
  mkdirSync(path.dirname(FICHIER_MAILS), { recursive: true });
  writeFileSync(FICHIER_MAILS, "");
}

export function enregistrerMailCapture(m: MailCapture): void {
  appendFileSync(FICHIER_MAILS, JSON.stringify(m) + "\n");
}

export function mailsCaptures(): MailCapture[] {
  if (!existsSync(FICHIER_MAILS)) return [];
  return readFileSync(FICHIER_MAILS, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as MailCapture);
}

/** Dernier code à 6 chiffres reçu par `email` (null tant qu'aucun message n'est arrivé). */
export function dernierCodePour(email: string): string | null {
  for (const m of mailsCaptures().reverse()) {
    if (!m.a.includes(email)) continue;
    const code = m.brut.match(/code de connexion\s*:\s*(\d{6})/i);
    if (code) return code[1];
  }
  return null;
}

/** Jeton du dernier lien « mot de passe oublié » reçu par `email` (le corps peut être encodé en quoted-printable). */
export function dernierJetonReinitialisationPour(email: string): string | null {
  for (const m of mailsCaptures().reverse()) {
    if (!m.a.includes(email)) continue;
    const texte = m.brut.replace(/=\r?\n/g, "").replace(/=3D/gi, "=");
    const lien = texte.match(/\/reinitialisation\?jeton=([A-Za-z0-9_%-]+)/);
    if (lien) return decodeURIComponent(lien[1]);
  }
  return null;
}
