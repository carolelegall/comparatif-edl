import { NextRequest, NextResponse } from "next/server";
import { estJson, ipClient } from "@/src/auth/http";
import { inscrire } from "@/src/auth/inscription";
import { inscriptionOuverte } from "@/src/config/env";

export async function POST(req: NextRequest) {
  if (!inscriptionOuverte()) return NextResponse.json({ erreur: "L'inscription en ligne n'est pas encore ouverte." }, { status: 404 });
  if (!estJson(req)) return NextResponse.json({ erreur: "Requête invalide." }, { status: 415 });
  const corps = await req.json().catch(() => null);
  if (!corps || typeof corps.nom !== "string" || typeof corps.email !== "string" || corps.cgu !== true) {
    return NextResponse.json({ erreur: "Renseignez votre nom, votre adresse e-mail et acceptez les conditions d'utilisation." }, { status: 400 });
  }
  try {
    const r = await inscrire(corps.nom, corps.email, ipClient(req));
    if (!r.ok && r.raison === "LIMITE") return NextResponse.json({ erreur: "Trop de demandes. Réessayez dans une heure." }, { status: 429 });
    if (!r.ok) return NextResponse.json({ erreur: "Nom ou adresse e-mail non valide." }, { status: 400 });
  } catch (err) {
    console.error("Inscription : envoi impossible", err);
    return NextResponse.json({ erreur: "L'e-mail n'a pas pu être envoyé. Réessayez dans un instant." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
