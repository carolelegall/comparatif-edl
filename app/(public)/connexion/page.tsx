import { inscriptionOuverte } from "@/src/config/env";
import { Connexion } from "@/src/ui/formulaire-connexion";

export const dynamic = "force-dynamic";

export default function PageConnexion() {
  return <Connexion inscription={inscriptionOuverte()} />;
}
