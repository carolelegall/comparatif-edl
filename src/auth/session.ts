import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/src/db";
import { hashJeton, nouveauJeton } from "./jetons";

export const COOKIE_SESSION = "session";
export const DUREE_SESSION_MS = 12 * 3600_000;
const SEUIL_PROLONGATION_MS = 3600_000;
/** Le cookie vit plus longtemps que la session : l'expiration glissante est portée par la base. */
export const DUREE_COOKIE_SESSION_S = 7 * 24 * 3600;

export type SessionAgence = { agenceId: string; agenceNom: string; sessionId: string; administrateur: boolean };

export async function creerSession(agenceId: string, ip: string | null, userAgent: string): Promise<string> {
  const jeton = nouveauJeton();
  await prisma.session.create({
    data: {
      agenceId,
      jetonHash: hashJeton(jeton),
      expireLe: new Date(Date.now() + DUREE_SESSION_MS),
      ip,
      userAgent: userAgent.slice(0, 500),
    },
  });
  return jeton;
}

export async function sessionDepuisJeton(jeton: string | undefined | null): Promise<SessionAgence | null> {
  if (!jeton) return null;
  const s = await prisma.session.findUnique({ where: { jetonHash: hashJeton(jeton) }, include: { agence: true } });
  if (!s) return null;
  const maintenant = Date.now();
  if (s.expireLe.getTime() <= maintenant) {
    await prisma.session.deleteMany({ where: { id: s.id } });
    return null;
  }
  if (s.agence.suspendue) return null;
  // Glissante : prolongée si la dernière prolongation date de plus d'une heure.
  if (s.expireLe.getTime() - maintenant < DUREE_SESSION_MS - SEUIL_PROLONGATION_MS) {
    await prisma.session.update({ where: { id: s.id }, data: { expireLe: new Date(maintenant + DUREE_SESSION_MS) } });
  }
  // Nom affiché dans l'application : le nom commercial choisi dans « Mon agence », sinon le nom du compte.
  return { agenceId: s.agenceId, agenceNom: s.agence.nomCommercial?.trim() || s.agence.nom, sessionId: s.id, administrateur: s.agence.administrateur };
}

export async function sessionCourante(): Promise<SessionAgence | null> {
  const jar = await cookies();
  return sessionDepuisJeton(jar.get(COOKIE_SESSION)?.value);
}

export async function supprimerSession(jeton: string | undefined | null): Promise<void> {
  if (!jeton) return;
  await prisma.session.deleteMany({ where: { jetonHash: hashJeton(jeton) } });
}

export class NonAuthentifie extends Error {
  constructor() {
    super("Non authentifié");
    this.name = "NonAuthentifie";
  }
}

/** Pour les route handlers : renvoie la session ou lève NonAuthentifie. */
export async function exigerSession(): Promise<SessionAgence> {
  const s = await sessionCourante();
  if (!s) throw new NonAuthentifie();
  return s;
}

export const reponseNonAuthentifie = () => NextResponse.json({ erreur: "Non authentifié." }, { status: 401 });

/** Enveloppe un handler : 401 JSON si pas de session, sinon appelle le handler avec la session. */
export function avecSession<A extends unknown[]>(handler: (session: SessionAgence, ...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(await exigerSession(), ...args);
    } catch (e) {
      if (e instanceof NonAuthentifie) return reponseNonAuthentifie();
      throw e;
    }
  };
}
