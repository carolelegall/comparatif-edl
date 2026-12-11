import type { Metadata } from "next";
import { Bloc, PageSimple } from "@/src/ui/page-simple";

export const metadata: Metadata = { title: "Centre d'aide" };

const QUESTIONS: { q: string; r: string }[] = [
  { q: "Comment créer un dossier ?", r: "Cliquez sur « + Créer un dossier », déposez l'état des lieux d'entrée et celui de sortie (PDF ou photos), puis lancez l'analyse." },
  { q: "Combien de temps dure l'analyse ?", r: "En général 5 à 15 minutes selon la taille des documents. Vous pouvez fermer la page et revenir plus tard." },
  { q: "L'analyse a échoué, que faire ?", r: "Aucun document n'est perdu : ouvrez le dossier et cliquez sur « Relancer »." },
  { q: "Comment retirer un élément du ménage ?", r: "Dans la ligne de ménage, cliquez sur la croix à côté de l'élément : les heures et le montant sont recalculés. La flèche permet de le remettre." },
  { q: "Que signifie « sur devis » ?", r: "Le montant n'est pas compté tant que le devis n'est pas saisi. Cliquez sur la ligne pour saisir le montant du devis, ou joignez le devis en PDF." },
  { q: "Comment récupérer un dossier supprimé ?", r: "Un dossier supprimé reste 30 jours dans la corbeille : ouvrez « Corbeille » dans le menu et cliquez sur « Restaurer »." },
];

export default function PageAide() {
  return (
    <PageSimple titre="Centre d'aide" intro="Les réponses aux questions les plus fréquentes.">
      <div className="space-y-3">
        {QUESTIONS.map(({ q, r }) => (
          <details key={q} className="group rounded-xl border bg-card px-5 py-4 shadow-xs">
            <summary className="cursor-pointer list-none font-medium marker:hidden">{q}</summary>
            <p className="mt-2 text-sm text-muted-foreground">{r}</p>
          </details>
        ))}
      </div>
      <Bloc titre="Un problème ?">
        <p className="text-muted-foreground">Écrivez-nous en décrivant le problème et, si possible, l&apos;adresse du dossier concerné. Adresse de contact à venir.</p>
      </Bloc>
    </PageSimple>
  );
}
