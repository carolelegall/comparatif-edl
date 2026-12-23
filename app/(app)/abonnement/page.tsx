import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { consommationAgence, tauxUsdEur } from "@/src/consommation/stats";
import { BientotDisponible, Bloc, PageSimple } from "@/src/ui/page-simple";
import { TableauConsommation } from "@/src/ui/tableau-consommation";
import { ANALYSES_ESSAI, etatEssai } from "@/src/agence/essai";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abonnement" };

// Formules provisoires : contenu et prix à définir avec l'administratrice.
const FORMULES = ["Essentiel", "Professionnel", "Agence"];

export default async function PageAbonnement() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const [mois, essai] = await Promise.all([consommationAgence(session.agenceId), etatEssai(session.agenceId)]);
  return (
    <PageSimple titre="Abonnement" intro="Votre formule actuelle, votre consommation et les autres formules proposées.">
      <Bloc titre="Votre formule">
        {essai.essai ? (
          <>
            <p className="font-medium">Essai gratuit — {essai.utilisees} analyse{essai.utilisees > 1 ? "s" : ""} utilisée{essai.utilisees > 1 ? "s" : ""} sur {ANALYSES_ESSAI}</p>
            <p className="text-muted-foreground">
              {essai.restantes > 0
                ? `Il vous reste ${essai.restantes} analyse${essai.restantes > 1 ? "s" : ""} offerte${essai.restantes > 1 ? "s" : ""}. Une analyse qui n'aboutit pas n'est pas comptée.`
                : "Votre essai est terminé. Vos dossiers restent consultables ; pour lancer de nouvelles analyses, choisissez un abonnement."}
            </p>
            <p className="text-muted-foreground">
              Le paiement en ligne arrive bientôt. En attendant, pour vous abonner, écrivez-nous à{" "}
              <a className="underline" href="mailto:contact@comparatif-edl.fr?subject=Abonnement%20chiffrEDL">contact@comparatif-edl.fr</a>.
            </p>
          </>
        ) : (
          <>
            <p className="font-medium">Phase de test — gratuite</p>
            <p className="text-muted-foreground">Vous pouvez créer des dossiers sans limite pendant la phase de test.</p>
          </>
        )}
      </Bloc>
      {session.administrateur ? (
        <Bloc titre="Votre consommation d'IA">
          <p className="text-muted-foreground">
            Nombre d&apos;analyses et coût estimé de l&apos;intelligence artificielle, mois par mois (au tarif public, converti en euros à titre indicatif).
            Les analyses interrompues ou relancées sont comptées dans le coût. Visible seulement par les administrateurs.
          </p>
          <TableauConsommation mois={mois} taux={tauxUsdEur()} avecCout />
        </Bloc>
      ) : (
        <Bloc titre="Vos analyses">
          <p className="text-muted-foreground">Nombre d&apos;analyses lancées, mois par mois.</p>
          <TableauConsommation mois={mois} taux={tauxUsdEur()} />
        </Bloc>
      )}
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
