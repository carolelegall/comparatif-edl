import { lireIdentiteApi, modifierIdentiteApi } from "@/src/agence/api";
import { avecSession } from "@/src/auth/session";

export const dynamic = "force-dynamic";

export const GET = avecSession((s) => lireIdentiteApi(s.agenceId));
export const PATCH = avecSession((s, req: Request) => modifierIdentiteApi(s.agenceId, req));
