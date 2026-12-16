import type { Metadata } from "next";
import { AIDE, EMAIL_CONTACT } from "@/src/aide/questions";
import { CentreAide } from "@/src/ui/centre-aide";
import { Bloc, PageSimple } from "@/src/ui/page-simple";

export const metadata: Metadata = { title: "Centre d'aide" };

export default function PageAide() {
  return (
    <PageSimple titre="Centre d'aide" intro="Les réponses aux questions les plus fréquentes, rubrique par rubrique.">
      <CentreAide rubriques={AIDE} />
      <Bloc titre="Vous n'avez pas trouvé la réponse ?">
        <p className="text-muted-foreground">
          Écrivez-nous à{" "}
          <a href={`mailto:${EMAIL_CONTACT}`} className="font-medium text-primary underline underline-offset-4">{EMAIL_CONTACT}</a>{" "}
          en décrivant le problème et, si possible, l&apos;adresse du dossier concerné. Nous répondons en général sous 48 heures ouvrées.
        </p>
      </Bloc>
    </PageSimple>
  );
}
