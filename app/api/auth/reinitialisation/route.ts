import { NextRequest, NextResponse } from "next/server";
import { estJson } from "@/src/auth/http";
import { LONGUEUR_MIN_MOT_DE_PASSE } from "@/src/auth/motdepasse";
import { reinitialiserMotDePasse } from "@/src/auth/reinitialisation";

const MESSAGES = {
  LIEN_INVALIDE: "Ce lien n'est plus valable (déjà utilisé ou expiré). Faites une nouvelle demande.",
  TROP_COURT: `Le mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`,
} as const;

export async function POST(req: NextRequest) {
  if (!estJson(req)) return NextResponse.json({ erreur: "Requête invalide." }, { status: 415 });
  const corps = await req.json().catch(() => null);
  if (!corps || typeof corps.jeton !== "string" || typeof corps.motDePasse !== "string" || corps.motDePasse.length > 200 || corps.jeton.length > 200) {
    return NextResponse.json({ erreur: "Requête invalide." }, { status: 400 });
  }
  const r = await reinitialiserMotDePasse(corps.jeton, corps.motDePasse);
  if (!r.ok) return NextResponse.json({ erreur: MESSAGES[r.raison] }, { status: 400 });
  return NextResponse.json({ ok: true });
}
