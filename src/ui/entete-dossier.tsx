"use client";

import { AlertCircle, AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { dureeOccupationAnnees } from "@/src/domain/duree";
import { formaterEuros, parserMontantCentimes } from "@/src/domain/nombres";
import type { DossierVue } from "@/src/dossiers/vue";
import { CelluleEditable, type ResultatSaisie } from "./cellule-editable";
import { formaterDate } from "./dates";
import { centimesVersSaisie, centimesVersTexte, formaterDuree } from "./formats";

type Props = {
  dossier: DossierVue;
  /** Envoie la modification (corps de l'API) ; `local` est appliqué tout de suite à l'écran. */
  modifier: (corps: Record<string, unknown>, local: Partial<DossierVue>) => void;
};

const dateDe = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`) : null);

const texteLibre = (max: number) => (s: string): ResultatSaisie<string | null> =>
  s.trim().length > max ? { ok: false, message: `${max} caractères maximum.` } : { ok: true, valeur: s.trim() || null };
const dateSaisie = (s: string): ResultatSaisie<string | null> => {
  if (s === "") return { ok: true, valeur: null };
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && d.getUTCFullYear() >= 1900
    ? { ok: true, valeur: s }
    : { ok: false, message: "Date invalide." };
};

function Champ({ nom, libelle, aVerifier, large, children }: { nom: string; libelle: string; aVerifier?: boolean; large?: boolean; children: ReactNode }) {
  return (
    <div data-testid={`champ-${nom}`} className={large ? "sm:col-span-2" : undefined}>
      <div className="mb-0.5 flex items-center gap-2 px-1.5">
        <span className="text-xs font-medium text-muted-foreground">{libelle}</span>
        {aVerifier && <Badge className="border-transparent bg-amber-100 px-2 py-0 text-[11px] text-amber-800">à vérifier</Badge>}
      </div>
      {children}
    </div>
  );
}

/** En-tête du dossier : logement, locataire, dates, durée d'occupation calculée, dépôt de garantie. */
export function EnteteDossier({ dossier: d, modifier }: Props) {
  const verif = (champ: string) => d.champsAVerifier.includes(champ);
  const { annees, erreur } = dureeOccupationAnnees(dateDe(d.dateEntree), dateDe(d.dateSortie));
  const vide = <span className="text-muted-foreground">à compléter</span>;

  const texte = (nom: "nom" | "adresseLogement" | "locataireNom" | "proprietaireNom" | "nouvelleAdresse", libelle: string, large = false) => (
    <Champ nom={nom} libelle={libelle} aVerifier={verif(nom)} large={large}>
      <CelluleEditable
        etiquette={libelle} className="font-medium" affichage={d[nom] ?? vide} texteAccessible={d[nom] ?? "à compléter"}
        saisieInitiale={d[nom] ?? ""} valider={texteLibre(300)} onSave={(v) => modifier({ [nom]: v }, { [nom]: v })}
      />
    </Champ>
  );
  const date = (nom: "dateEntree" | "dateSortie", libelle: string) => (
    <Champ nom={nom} libelle={libelle} aVerifier={verif(nom)}>
      <CelluleEditable
        etiquette={libelle} type="date" className="font-medium"
        affichage={d[nom] ? <span className="tabular-nums">{formaterDate(dateDe(d[nom])!)}</span> : vide}
        texteAccessible={d[nom] ? formaterDate(dateDe(d[nom])!) : "à compléter"}
        saisieInitiale={d[nom] ?? ""} valider={dateSaisie} onSave={(v) => modifier({ [nom]: v }, { [nom]: v })}
      />
    </Champ>
  );

  return (
    <section aria-label="Informations du dossier" className="rounded-xl border bg-secondary p-5">
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        {texte("nom", "Nom du dossier (titre et nom du PDF)", true)}
        {texte("adresseLogement", "Adresse du logement", true)}
        {texte("proprietaireNom", "Propriétaire")}
        {texte("locataireNom", "Locataire")}
        {texte("nouvelleAdresse", "Nouvelle adresse du locataire", true)}
        {date("dateEntree", "Date d'entrée")}
        {date("dateSortie", "Date de sortie")}
        <div>
          <div className="mb-0.5 px-1.5 text-xs font-medium text-muted-foreground">Durée d&apos;occupation</div>
          <p data-testid="duree" className="px-1.5 py-1 text-[13px] font-medium tabular-nums">
            {annees === null ? <span className="text-amber-700">à compléter</span> : formaterDuree(dateDe(d.dateEntree), dateDe(d.dateSortie))}
          </p>
        </div>
        <Champ nom="depotCentimes" libelle="Dépôt de garantie" aVerifier={verif("depotCentimes")}>
          <CelluleEditable
            etiquette="Dépôt de garantie" className="font-medium" align="gauche"
            affichage={d.depotCentimes === null ? vide : <span className="tabular-nums">{formaterEuros(d.depotCentimes)}</span>}
            texteAccessible={d.depotCentimes === null ? "à compléter" : formaterEuros(d.depotCentimes)}
            saisieInitiale={d.depotCentimes === null ? "" : centimesVersSaisie(d.depotCentimes)}
            valider={(s): ResultatSaisie<number> => {
              const c = parserMontantCentimes(s);
              return c === null || c > 100_000_000 ? { ok: false, message: "Montant invalide : saisissez un nombre, par exemple 800,00." } : { ok: true, valeur: c };
            }}
            onSave={(c) => modifier({ depot: centimesVersTexte(c) }, { depotCentimes: c })}
          />
        </Champ>
      </div>
      {erreur && (
        <div
          role="alert"
          className={`mt-4 flex items-start gap-2 rounded-lg p-3 text-sm ${erreur === "SORTIE_AVANT_ENTREE" ? "bg-destructive/10 text-destructive" : "bg-amber-50 text-amber-900"}`}
        >
          {erreur === "SORTIE_AVANT_ENTREE" ? <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <p>
            {erreur === "SORTIE_AVANT_ENTREE"
              ? "La date de sortie est antérieure à la date d'entrée : vérifiez les dates. La vétusté n'est pas recalculée tant que la durée est invalide."
              : "Durée d'occupation à compléter : renseignez les dates d'entrée et de sortie pour calculer la vétusté."}
          </p>
        </div>
      )}
    </section>
  );
}
