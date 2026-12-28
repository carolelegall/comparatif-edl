import { NextRequest, NextResponse } from "next/server";
import { demarrerConnexion } from "@/src/auth/otp";
import { COOKIE_ETAPE, DUREE_ETAPE_S, estJson, ipClient, optionsCookie } from "@/src/auth/http";

const MESSAGES = {
  IDENTIFIANTS: ["Identifiants incorrects.", 401],
  LIMITE: ["Trop de tentatives. Réessayez dans quelques minutes.", 429],
  SUSPENDU: ["Ce compte est suspendu. Contactez-nous.", 403],
} as const;

export async function POST(req: NextRequest) {
  if (!estJson(req)) return NextResponse.json({ erreur: "Requête invalide." }, { status: 415 });
  const corps = await req.json().catch(() => null);
  if (!corps || typeof corps.email !== "string" || typeof corps.motDePasse !== "string") {
    return NextResponse.json({ erreur: "Identifiants incorrects." }, { status: 400 });
  }
  const r = await demarrerConnexion(corps.email, corps.motDePasse, ipClient(req));
  if (!r.ok) {
    const [erreur, status] = MESSAGES[r.raison];
    return NextResponse.json({ erreur }, { status });
  }
  const rep = NextResponse.json({ ok: true });
  rep.cookies.set(COOKIE_ETAPE, r.jetonEtape, optionsCookie(DUREE_ETAPE_S));
  return rep;
}
