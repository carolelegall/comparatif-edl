import { envOuDefaut } from "@/src/config/env";
import type { NextRequest } from "next/server";

export const COOKIE_ETAPE = "etape";
export const DUREE_ETAPE_S = 10 * 60;

export function optionsCookie(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}

/**
 * IP du client. Seules les entrées ajoutées par NOTRE proxy (à droite de X-Forwarded-For) sont fiables :
 * on prend l'entrée d'indice `longueur - TRUSTED_PROXY_HOPS` (1 par défaut). Les entrées de gauche,
 * forgeables par le client, sont ignorées. Repli sur X-Real-IP ; sinon null (pas de limite par IP).
 */
export function ipClient(req: { headers: Pick<Headers, "get"> }): string | null {
  const brut = Number.parseInt(envOuDefaut("TRUSTED_PROXY_HOPS", "1"), 10);
  const sauts = Number.isInteger(brut) && brut >= 1 ? brut : 1;
  const entrees = (req.headers.get("x-forwarded-for") ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  const ip = entrees[entrees.length - sauts] ?? req.headers.get("x-real-ip")?.trim();
  return ip || null;
}

export const estJson = (req: NextRequest) => (req.headers.get("content-type") ?? "").includes("application/json");
