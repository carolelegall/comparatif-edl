import { env } from "@/src/config/env";
import { createHash, createHmac, randomBytes } from "node:crypto";

export const nouveauJeton = (): string => randomBytes(32).toString("base64url");

export const hashJeton = (jeton: string): string => createHash("sha256").update(jeton).digest("hex");

function secret(): string {
  const s = env("APP_SECRET");
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET non configuré.");
  return "secret-de-developpement";
}

/** Empreinte HMAC d'un code à 6 chiffres (la base seule ne permet pas de le retrouver). */
export const hashCode = (code: string): string => createHmac("sha256", secret()).update(code).digest("hex");

/** Signature HMAC (hex) d'une valeur : prouve qu'elle a été émise par l'application. */
export const signer = (valeur: string): string => createHmac("sha256", secret()).update(valeur).digest("hex");
