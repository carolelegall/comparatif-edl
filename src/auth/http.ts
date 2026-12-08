import type { NextRequest } from "next/server";

export const COOKIE_ETAPE = "etape";
export const DUREE_ETAPE_S = 10 * 60;

export function optionsCookie(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}

/** IP du client (derrière le proxy de l'hébergeur : premier élément de X-Forwarded-For). */
export function ipClient(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "inconnue";
}

export const estJson = (req: NextRequest) => (req.headers.get("content-type") ?? "").includes("application/json");
