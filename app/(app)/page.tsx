import type { Statut } from "@prisma/client";
import { sessionCourante } from "@/src/auth/session";
import { compteurs, listerDossiers } from "@/src/dossiers/depot";
import { Compteurs } from "@/src/ui/compteurs";
import { BoutonCreer, ListeDossiers } from "@/src/ui/liste-dossiers";
import { DateHeure } from "@/src/ui/date-heure";
import { FiltreStatut } from "@/src/ui/filtre-statut";
import { Recherche } from "@/src/ui/recherche";

const STATUTS: readonly Statut[] = ["A_TRAITER", "EN_COURS", "VALIDE"];

export default async function Accueil({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string | string[]; q?: string | string[] }>;
}) {
  const session = await sessionCourante(); // déjà garanti par le layout
  if (!session) return null;
  const sp = await searchParams;
  const brut = Array.isArray(sp.statut) ? sp.statut[0] : sp.statut;
  const statut = STATUTS.find((s) => s === brut);
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() || undefined;

  const [valeurs, dossiers] = await Promise.all([
    compteurs(session.agenceId),
    listerDossiers(session.agenceId, { recherche: q, statut }),
  ]);
  const aucunDossier = valeurs.aTraiter + valeurs.enCours + valeurs.valides === 0;

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xl font-semibold tracking-tight">Bonjour et bienvenue sur chiffrEDL</p>
        <DateHeure />
      </div>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Dossiers</h1>
        {!aucunDossier && <BoutonCreer />}
      </div>
      <Compteurs valeurs={valeurs} statutActif={statut} q={q} />
      {!aucunDossier && (
        <div className="flex flex-wrap items-center gap-3">
          <FiltreStatut />
          <Recherche />
        </div>
      )}
      <ListeDossiers dossiers={dossiers} filtre={Boolean(q || statut) && !aucunDossier} />
    </div>
  );
}
