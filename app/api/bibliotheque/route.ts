import { avecSession } from "@/src/auth/session";
import { bibliothequeApi } from "@/src/bibliotheque/api";

export const dynamic = "force-dynamic";

/** Bibliothèque de prix de l'agence (et, pour les administratrices, bibliothèque commune et grille de vétusté). */
export const POST = avecSession(async (s, req: Request) => bibliothequeApi(s.agenceId, req));
