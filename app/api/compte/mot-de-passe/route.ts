import { NextRequest, NextResponse } from "next/server";
import { avecSession } from "@/src/auth/session";
import { estJson } from "@/src/auth/http";
import { LONGUEUR_MIN_MOT_DE_PASSE } from "@/src/auth/motdepasse";
import { changerMotDePasse } from "@/src/auth/reinitialisation";

export const dynamic = "force-dynamic";

const MESSAGES = {
  ACTUEL_INCORRECT: ["Le mot de passe actuel est incorrect.", 400],
  TROP_COURT: [`Le nouveau mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`, 400],
  LIMITE: ["Trop de tentatives. Réessayez dans quelques minutes.", 429],
} as const;

export const POST = avecSession(async (s, req: NextRequest) => {
  if (!estJson(req)) return NextResponse.json({ erreur: "Requête invalide." }, { status: 415 });
  const corps = await req.json().catch(() => null);
  if (!corps || typeof corps.actuel !== "string" || typeof corps.nouveau !== "string" || corps.actuel.length > 200 || corps.nouveau.length > 200) {
    return NextResponse.json({ erreur: "Requête invalide." }, { status: 400 });
  }
  const r = await changerMotDePasse(s.agenceId, s.sessionId, corps.actuel, corps.nouveau);
  if (!r.ok) {
    const [erreur, status] = MESSAGES[r.raison];
    return NextResponse.json({ erreur }, { status });
  }
  return NextResponse.json({ ok: true });
});
