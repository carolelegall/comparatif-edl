import Link from "next/link";
import { FolderOpen, Info } from "lucide-react";
import type { Dossier, Statut } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { etatAnalyseEffectif } from "@/src/domain/statuts";
import { formaterDate, plusUnMois } from "./dates";

const STATUTS: Record<Statut, { libelle: string; variante: "accent" | "secondary" | "outline" }> = {
  A_TRAITER: { libelle: "Créé", variante: "outline" },
  EN_COURS: { libelle: "En cours", variante: "accent" },
  VALIDE: { libelle: "Validé", variante: "secondary" },
};

const INFO_DELAI = "2 mois si l'état des lieux de sortie présente des différences avec l'entrée";

export function BoutonCreer(props: { className?: string }) {
  return (
    <Button asChild size="lg" className={props.className}>
      <Link href="/dossiers/nouveau">
        + Créer un dossier
      </Link>
    </Button>
  );
}

export function ListeDossiers({ dossiers, filtre }: { dossiers: Dossier[]; filtre: boolean }) {
  if (dossiers.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed bg-card px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <FolderOpen className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <p className="text-lg font-semibold">{filtre ? "Aucun dossier ne correspond" : "Aucun dossier pour l'instant"}</p>
          <p className="text-sm text-muted-foreground">
            {filtre
              ? "Modifiez la recherche ou retirez le filtre."
              : "Déposez les états des lieux d'entrée et de sortie, nous préparons la comparaison."}
          </p>
        </div>
        {!filtre && <BoutonCreer />}
      </div>
    );
  }

  const maintenant = new Date();
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Logement</TableHead>
            <TableHead>Locataire</TableHead>
            <TableHead>Propriétaire</TableHead>
            <TableHead>Sortie</TableHead>
            <TableHead>Restitution du dépôt</TableHead>
            <TableHead className="text-right">Statut</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {dossiers.map((d) => {
            const analyse = etatAnalyseEffectif(d, maintenant).analyse;
            const statut = STATUTS[d.statut];
            return (
              <TableRow key={d.id} className="relative">
                <TableCell className="font-medium">
                  <Link
                    href={`/dossiers/${d.id}`}
                    className="outline-none after:absolute after:inset-0 focus-visible:underline"
                  >
                    {d.adresseLogement ?? "Adresse non renseignée"}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{d.locataireNom ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{d.proprietaireNom ?? "—"}</TableCell>
                <TableCell className="tabular-nums text-muted-foreground">
                  {d.dateSortie ? formaterDate(d.dateSortie) : "—"}
                </TableCell>
                <TableCell className="tabular-nums text-muted-foreground">
                  {d.dateSortie ? (
                    <span
                      title={INFO_DELAI}
                      data-testid="date-restitution"
                      className="relative z-10 inline-flex cursor-help items-center gap-1.5"
                    >
                      {formaterDate(plusUnMois(d.dateSortie))}
                      <Info className="size-3.5" aria-hidden />
                      <span className="sr-only">({INFO_DELAI})</span>
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    {analyse === "EN_COURS" && <Badge variant="accent">Analyse en cours…</Badge>}
                    {analyse === "ECHEC" && <Badge variant="destructive">Analyse impossible</Badge>}
                    <Badge variant={statut.variante}>{statut.libelle}</Badge>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
