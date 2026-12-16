import Link from "next/link";
import type { Statut } from "@prisma/client";
import { CircleCheckBig, FilePlus2, Hourglass, type LucideIcon } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Valeurs = { aTraiter: number; enCours: number; valides: number };

const CARTES: { statut: Statut; libelle: string; detail: string; cle: keyof Valeurs; icone: LucideIcon }[] = [
  { statut: "A_TRAITER", libelle: "Dossiers créés", detail: "Pas encore ouverts", cle: "aTraiter", icone: FilePlus2 },
  { statut: "EN_COURS", libelle: "Dossiers en cours", detail: "En cours de vérification", cle: "enCours", icone: Hourglass },
  { statut: "VALIDE", libelle: "Dossiers validés", detail: "Prêts à être envoyés", cle: "valides", icone: CircleCheckBig },
];

/** Cartes cliquables : un clic filtre la liste, un second clic retire le filtre. */
export function Compteurs({ valeurs, statutActif, q }: { valeurs: Valeurs; statutActif?: Statut; q?: string }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {CARTES.map(({ statut, libelle, detail, cle, icone: Icone }) => {
        const actif = statut === statutActif;
        const params = new URLSearchParams();
        if (!actif) params.set("statut", statut);
        if (q) params.set("q", q);
        const href = params.size ? `/?${params}` : "/";
        return (
          <Link
            key={statut}
            href={href}
            aria-current={actif ? "true" : undefined}
            className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <Card className={cn("gap-2 bg-secondary shadow-none transition-colors hover:border-primary/40", actif && "border-primary ring-1 ring-primary")}>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{libelle}</CardTitle>
                <span className="flex size-9 items-center justify-center rounded-lg bg-card text-accent-foreground">
                  <Icone className="size-4.5" aria-hidden />
                </span>
              </div>
              <span className={cn("text-3xl font-semibold tabular-nums tracking-tight", actif && "text-primary")}>{valeurs[cle]}</span>
              <span className="text-xs text-muted-foreground">{detail}</span>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
