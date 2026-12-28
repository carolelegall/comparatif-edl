import { NextRequest, NextResponse } from "next/server";
import { estJson, ipClient } from "@/src/auth/http";
import { demanderReinitialisation } from "@/src/auth/reinitialisation";

export async function POST(req: NextRequest) {
  if (!estJson(req)) return NextResponse.json({ erreur: "Requête invalide." }, { status: 415 });
  const corps = await req.json().catch(() => null);
  if (!corps || typeof corps.email !== "string" || corps.email.length > 320) {
    return NextResponse.json({ erreur: "Adresse e-mail invalide." }, { status: 400 });
  }
  try {
    const r = await demanderReinitialisation(corps.email, ipClient(req));
    if (!r.ok) return NextResponse.json({ erreur: "Trop de demandes. Réessayez dans quelques minutes." }, { status: 429 });
  } catch (err) {
    console.error("Mot de passe oublié : envoi impossible", err);
    return NextResponse.json({ erreur: "L'e-mail n'a pas pu être envoyé. Réessayez dans un instant." }, { status: 503 });
  }
  // Même réponse que l'adresse ait un compte ou non.
  return NextResponse.json({ ok: true });
}
