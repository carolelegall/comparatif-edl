import { NextRequest, NextResponse } from "next/server";
import { validerCode } from "@/src/auth/otp";
import { COOKIE_SESSION, DUREE_COOKIE_SESSION_S } from "@/src/auth/session";
import { COOKIE_ETAPE, estJson, ipClient, optionsCookie } from "@/src/auth/http";

const MESSAGES = {
  CODE: ["Code incorrect.", 401],
  EXPIRE: ["Code expiré. Reconnectez-vous pour recevoir un nouveau code.", 410],
  TROP_DE_TENTATIVES: ["Trop d'essais. Reconnectez-vous pour recevoir un nouveau code.", 429],
  LIMITE: ["Trop de codes erronés. Compte bloqué temporairement.", 429],
} as const;

export async function POST(req: NextRequest) {
  if (!estJson(req)) return NextResponse.json({ erreur: "Requête invalide." }, { status: 415 });
  const corps = await req.json().catch(() => null);
  const jetonEtape = req.cookies.get(COOKIE_ETAPE)?.value;
  if (!jetonEtape || !corps || typeof corps.code !== "string") {
    return NextResponse.json({ erreur: MESSAGES.EXPIRE[0] }, { status: 410 });
  }
  const r = await validerCode(jetonEtape, corps.code, ipClient(req), req.headers.get("user-agent") ?? "");
  if (!r.ok) {
    const [erreur, status] = MESSAGES[r.raison];
    const rep = NextResponse.json({ erreur }, { status });
    if (r.raison !== "CODE") rep.cookies.delete(COOKIE_ETAPE);
    return rep;
  }
  const rep = NextResponse.json({ ok: true });
  rep.cookies.set(COOKIE_SESSION, r.jetonSession, optionsCookie(DUREE_COOKIE_SESSION_S));
  rep.cookies.delete(COOKIE_ETAPE);
  return rep;
}
