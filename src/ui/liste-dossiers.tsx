import Link from "next/link";
import { FilePlus2, FolderOpen, Info } from "lucide-react";
import type { Dossier, Statut } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { etatAnalyseEffectif } from "@/src/domain/statuts";
import { dateEffacement } from "@/src/dossiers/corbeille";
import type { Rangement } from "@/src/dossiers/depot";
import { ActionsDossier } from "./actions-dossier";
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
        <FilePlus2 aria-hidden /> Nouveau dossier
      </Link>
    </Button>
  );
}

const VIDE: Record<Rangement, { titre: string; texte: string }> = {
  ACTIFS: { titre: "Aucun dossier pour l'instant", texte: "Déposez les états des lieux d'entrée et de sortie, nous préparons la comparaison." },
  ARCHIVES: { titre: "Aucun dossier archivé", texte: "Les dossiers archivés depuis la liste principale apparaissent ici." },
  CORBEILLE: { titre: "La corbeille est vide", texte: "Un dossier supprimé reste ici 30 jours, puis il est effacé définitivement." },
};

export function ListeDossiers({ dossiers, filtre, rangement = "ACTIFS" }: { dossiers: Dossier[]; filtre: boolean; rangement?: Rangement }) {
  if (dossiers.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed bg-card px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <FolderOpen className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <p className="text-lg font-semibold">{filtre ? "Aucun dossier ne correspond" : VIDE[rangement].titre}</p>
          <p className="text-sm text-muted-foreground">{filtre ? "Modifiez la recherche ou retirez le filtre." : VIDE[rangement].texte}</p>
        </div>
        {!filtre && rangement === "ACTIFS" && <BoutonCreer />}
      </div>
    );
  }

  const maintenant = new Date();
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Logement</TableHead>
            <TableHead>Propriétaire</TableHead>
            <TableHead>Locataire</TableHead>
            <TableHead>Sortie</TableHead>
            <TableHead>{rangement === "CORBEILLE" ? "Effacement définitif" : "Restitution du dépôt"}</TableHead>
            <TableHead className="text-right">Statut</TableHead>
            <TableHead className="w-24 text-right"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {dossiers.map((d) => {
            const analyse = etatAnalyseEffectif(d, maintenant).analyse;
            const statut = STATUTS[d.statut];
            return (
              <TableRow key={d.id} className="relative">
                <TableCell className="font-medium">
                  {rangement === "CORBEILLE" ? (
                    d.nom ?? d.adresseLogement ?? "Adresse non renseignée"
                  ) : (
                    <Link href={`/dossiers/${d.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
                      {d.nom ?? d.adresseLogement ?? "Adresse non renseignée"}
                    </Link>
                  )}
                  {d.nom && d.adresseLogement && <span className="block text-xs font-normal text-muted-foreground">{d.adresseLogement}</span>}
                </TableCell>
                <TableCell className="text-muted-foreground">{d.proprietaireNom ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{d.locataireNom ?? "—"}</TableCell>
                <TableCell className="tabular-nums text-muted-foreground">
                  {d.dateSortie ? formaterDate(d.dateSortie) : "—"}
                </TableCell>
                <TableCell className="tabular-nums text-muted-foreground">
                  {rangement === "CORBEILLE" && d.supprimeLe ? formaterDate(dateEffacement(d.supprimeLe)) : d.dateSortie ? (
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
                <TableCell><ActionsDossier id={d.id} rangement={rangement} /></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
