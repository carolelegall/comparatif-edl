import type { Statut } from "@prisma/client";
import { sessionCourante } from "@/src/auth/session";
import { compteurs, listerDossiers } from "@/src/dossiers/depot";
import { Compteurs } from "@/src/ui/compteurs";
import { BoutonCreer, ListeDossiers } from "@/src/ui/liste-dossiers";
import { saisonA } from "@/src/domain/saison";
import { DateHeure } from "@/src/ui/date-heure";
import { IllustrationSaison } from "@/src/ui/illustration-saison";
import { FiltreStatut } from "@/src/ui/filtre-statut";
import { Recherche } from "@/src/ui/recherche";
import { etatEssai } from "@/src/agence/essai";
import { BandeauEssai } from "@/src/ui/bandeau-essai";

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

  const [valeurs, dossiers, essai] = await Promise.all([
    compteurs(session.agenceId),
    listerDossiers(session.agenceId, { recherche: q, statut }),
    etatEssai(session.agenceId),
  ]);
  const aucunDossier = valeurs.aTraiter + valeurs.enCours + valeurs.valides === 0;

  return (
    <div data-fond-blanc className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="space-y-1.5">
          <DateHeure />
          <h1 className="text-2xl font-semibold tracking-tight">Bonjour, bienvenue sur chiffrEDL</h1>
          <p className="text-sm text-muted-foreground">Retrouvez vos dossiers et suivez vos analyses en un coup d&apos;œil.</p>
        </div>
        <div className="hidden lg:block"><IllustrationSaison saison={saisonA(new Date())} /></div>
        <BoutonCreer className="lg:justify-self-end" />
      </div>
      <BandeauEssai etat={essai} />
      <Compteurs valeurs={valeurs} statutActif={statut} q={q} />
      <section aria-labelledby="titre-dossiers" className="space-y-4 rounded-xl border bg-secondary p-5">
        <div>
          <h2 id="titre-dossiers" className="text-lg font-semibold">Dossiers</h2>
          <p className="text-sm text-muted-foreground">Suivez l&apos;avancement de vos états des lieux.</p>
        </div>
        {!aucunDossier && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-60 flex-1"><Recherche /></div>
            <FiltreStatut />
          </div>
        )}
        <ListeDossiers dossiers={dossiers} filtre={Boolean(q || statut) && !aucunDossier} />
      </section>
    </div>
  );
}
