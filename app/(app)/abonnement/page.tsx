import type { Metadata } from "next";
import { BientotDisponible, Bloc, PageSimple } from "@/src/ui/page-simple";

export const metadata: Metadata = { title: "Abonnement" };

// Formules provisoires : contenu et prix à définir avec l'administratrice.
const FORMULES = ["Essentiel", "Professionnel", "Agence"];

export default function PageAbonnement() {
  return (
    <PageSimple titre="Abonnement" intro="Votre formule actuelle et les autres formules proposées.">
      <Bloc titre="Votre formule">
        <p className="font-medium">Phase de test — gratuite</p>
        <p className="text-muted-foreground">Vous pouvez créer des dossiers sans limite pendant la phase de test.</p>
      </Bloc>
      <div className="grid gap-4 md:grid-cols-3">
        {FORMULES.map((f) => (
          <Bloc key={f} titre={f}>
            <p className="text-muted-foreground">Contenu et prix à venir.</p>
            <BientotDisponible />
          </Bloc>
        ))}
      </div>
    </PageSimple>
  );
}
