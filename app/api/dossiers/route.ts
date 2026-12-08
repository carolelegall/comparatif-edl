import { avecSession } from "@/src/auth/session";
import { creerDossierDepuisRequete } from "@/src/dossiers/creer-depuis-requete";

export const dynamic = "force-dynamic";

export const POST = avecSession((session, req: Request) => creerDossierDepuisRequete(session.agenceId, req));
