import { NextRequest, NextResponse } from "next/server";
import { COOKIE_SESSION, supprimerSession } from "@/src/auth/session";

export async function POST(req: NextRequest) {
  await supprimerSession(req.cookies.get(COOKIE_SESSION)?.value);
  const rep = NextResponse.redirect(new URL("/connexion", req.url), 303);
  rep.cookies.delete(COOKIE_SESSION);
  return rep;
}
