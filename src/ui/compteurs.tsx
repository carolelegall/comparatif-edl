import Link from "next/link";
import type { Statut } from "@prisma/client";
import { Card, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Valeurs = { aTraiter: number; enCours: number; valides: number };

const CARTES: { statut: Statut; libelle: string; cle: keyof Valeurs }[] = [
  { statut: "A_TRAITER", libelle: "À traiter", cle: "aTraiter" },
  { statut: "EN_COURS", libelle: "En cours", cle: "enCours" },
  { statut: "VALIDE", libelle: "Validés", cle: "valides" },
];

/** Cartes cliquables : un clic filtre la liste, un second clic retire le filtre. */
export function Compteurs({ valeurs, statutActif, q }: { valeurs: Valeurs; statutActif?: Statut; q?: string }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {CARTES.map(({ statut, libelle, cle }) => {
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
            <Card
              className={cn(
                "gap-3 transition-colors hover:border-primary/40",
                actif && "border-primary bg-accent ring-1 ring-primary",
              )}
            >
              <CardTitle>{libelle}</CardTitle>
              <span className={cn("text-4xl font-semibold tabular-nums tracking-tight", actif && "text-primary")}>
                {valeurs[cle]}
              </span>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
