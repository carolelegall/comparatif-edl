import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { consommationAgence, tauxUsdEur } from "@/src/consommation/stats";
import { BientotDisponible, Bloc, PageSimple } from "@/src/ui/page-simple";
import { TableauConsommation } from "@/src/ui/tableau-consommation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abonnement" };

// Formules provisoires : contenu et prix à définir avec l'administratrice.
const FORMULES = ["Essentiel", "Professionnel", "Agence"];

export default async function PageAbonnement() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const mois = await consommationAgence(session.agenceId);
  return (
    <PageSimple titre="Abonnement" intro="Votre formule actuelle, votre consommation et les autres formules proposées.">
      <Bloc titre="Votre formule">
        <p className="font-medium">Phase de test — gratuite</p>
        <p className="text-muted-foreground">Vous pouvez créer des dossiers sans limite pendant la phase de test.</p>
      </Bloc>
      <Bloc titre="Votre consommation d'IA">
        <p className="text-muted-foreground">
          Nombre d&apos;analyses et coût estimé de l&apos;intelligence artificielle, mois par mois (au tarif public, converti en euros à titre indicatif).
          Les analyses interrompues ou relancées sont comptées dans le coût.
        </p>
        <TableauConsommation mois={mois} taux={tauxUsdEur()} />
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
