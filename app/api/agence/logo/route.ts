import { envoyerLogoApi, lireLogoApi, retirerLogoApi } from "@/src/agence/api";
import { avecSession } from "@/src/auth/session";

export const dynamic = "force-dynamic";

export const GET = avecSession((s) => lireLogoApi(s.agenceId));
export const POST = avecSession((s, req: Request) => envoyerLogoApi(s.agenceId, req));
export const DELETE = avecSession((s) => retirerLogoApi(s.agenceId));
