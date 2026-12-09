import { Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formaterEuros } from "@/src/domain/nombres";
import type { Recap } from "@/src/domain/recap";

type Props = { dossierId: string; recap: Recap; depotRenseigne: boolean; valide: boolean; enCours: boolean; onBasculer: () => void };

function Ligne({ nom, libelle, valeur, fort, moins }: { nom: string; libelle: string; valeur: number; fort?: boolean; moins?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-1.5 text-sm", fort && "border-t pt-3 font-semibold")}>
      <dt className={cn(!fort && "text-muted-foreground")}>{libelle}</dt>
      <dd data-testid={`recap-${nom}`} className="tabular-nums">{moins && valeur > 0 ? "− " : ""}{formaterEuros(valeur)}</dd>
    </div>
  );
}

/** Récapitulatif : carte fixe à droite sur grand écran, en bas sinon. */
export function Recapitulatif({ dossierId, recap: r, depotRenseigne, valide, enCours, onBasculer }: Props) {
  const restitution = r.aRestituer > 0;
  return (
    <aside aria-label="Récapitulatif" className="space-y-4 rounded-xl border bg-card p-5 shadow-xs xl:sticky xl:top-6">
      <h2 className="text-lg font-semibold tracking-tight">Récapitulatif</h2>
      <dl>
        <Ligne nom="depot" libelle="Dépôt de garantie" valeur={r.depot} />
        {!depotRenseigne && <p className="pb-1 text-xs text-amber-700">Dépôt non renseigné : à compléter dans l&apos;en-tête.</p>}
        <Ligne nom="brut" libelle="Total des imputations (brut)" valeur={r.totalBrut} />
        <Ligne nom="vetuste" libelle="Vétusté déduite" valeur={r.vetusteDeduite} moins />
        <Ligne nom="net-imputations" libelle="Imputations après vétusté" valeur={r.netImputations} />
        <Ligne nom="autres" libelle="Autres retenues" valeur={r.autresRetenues} />
        <Ligne nom="net-retenu" libelle="Net retenu" valeur={r.netRetenu} fort />
      </dl>
      <div
        data-testid="recap-resultat"
        className={cn("rounded-lg p-4", restitution ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground")}
      >
        <p className="text-sm font-semibold">{restitution ? "Somme à restituer" : "Total dû par le locataire"}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight">{formaterEuros(restitution ? r.aRestituer : r.totalDu)}</p>
      </div>
      {r.lignesIncompletes > 0 && (
        <p data-testid="recap-incompletes" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          {r.lignesIncompletes} ligne{r.lignesIncompletes > 1 ? "s" : ""} incomplète{r.lignesIncompletes > 1 ? "s" : ""} (montant manquant ou vétusté à compléter) :{" "}
          {r.lignesIncompletes > 1 ? "non comptées" : "non comptée"} dans ce total.
        </p>
      )}
      <Button className="w-full" variant={valide ? "outline" : "default"} size="lg" onClick={onBasculer} disabled={enCours}>
        {enCours && <Loader2 className="animate-spin" aria-hidden />}
        {valide ? "Repasser en cours" : "Valider le dossier"}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={`/dossiers/${dossierId}/imprimer?imprimer=1`} target="_blank" rel="noreferrer">
            <Printer aria-hidden /> Imprimer
          </a>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={`/api/dossiers/${dossierId}/pdf`} download>
            <Download aria-hidden /> Télécharger le PDF
          </a>
        </Button>
      </div>
    </aside>
  );
}
