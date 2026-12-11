import { env, envEntier, envOuDefaut } from "@/src/config/env";
import nodemailer, { type Transporter } from "nodemailer";

export type MailEnvoye = { a: string; sujet: string; texte: string };

const memoire: MailEnvoye[] = [];

let transportSmtp: Transporter | undefined;

function enMemoire(): boolean {
  if (process.env.MAIL_TRANSPORT === "memoire" && process.env.NODE_ENV === "production") {
    throw new Error("MAIL_TRANSPORT=memoire est interdit en production.");
  }
  return process.env.NODE_ENV === "test" || process.env.MAIL_TRANSPORT === "memoire";
}

export async function envoyerMail(a: string, sujet: string, texte: string): Promise<void> {
  if (enMemoire()) {
    memoire.push({ a, sujet, texte });
    return;
  }
  const hote = env("SMTP_HOST");
  if (!hote) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_HOST non configuré.");
    console.log(`[mail] À : ${a}\n[mail] Sujet : ${sujet}\n${texte}\n`);
    return;
  }
  const port = envEntier("SMTP_PORT", 587);
  transportSmtp ??= nodemailer.createTransport({
    host: hote,
    port,
    secure: port === 465,
    auth: env("SMTP_USER") ? { user: env("SMTP_USER"), pass: process.env.SMTP_PASS } : undefined,
  });
  await transportSmtp.sendMail({ from: envOuDefaut("SMTP_FROM", "no-reply@localhost"), to: a, subject: sujet, text: texte });
}

// Aides réservées aux tests (transport mémoire).
export const mailsEnvoyes = (): MailEnvoye[] => memoire;
export const viderMails = (): void => {
  memoire.length = 0;
};
export function dernierCodeEnvoye(): string | undefined {
  for (let i = memoire.length - 1; i >= 0; i--) {
    const m = memoire[i].texte.match(/\b(\d{6})\b/);
    if (m && /code/i.test(memoire[i].sujet)) return m[1];
  }
  return undefined;
}
