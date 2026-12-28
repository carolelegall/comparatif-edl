import { lienValable } from "@/src/auth/reinitialisation";
import { LONGUEUR_MIN_MOT_DE_PASSE } from "@/src/auth/motdepasse";
import { CadreAuth, classeLien } from "@/src/ui/cadre-auth";
import { FormulaireReinitialisation } from "@/src/ui/formulaire-reinitialisation";

export const dynamic = "force-dynamic";

export default async function Reinitialisation({ searchParams }: { searchParams: Promise<{ jeton?: string | string[]; bienvenue?: string | string[] }> }) {
  const sp = await searchParams;
  const brut = sp.jeton;
  const bienvenue = sp.bienvenue === "1";
  const jeton = typeof brut === "string" && brut.length <= 200 ? brut : null;
  if (!jeton || !(await lienValable(jeton))) {
    return (
      <CadreAuth titre="Lien expiré">
        <p className="text-sm text-muted-foreground">Ce lien n&apos;est plus valable : il a déjà servi, ou il a expiré. Demandez-en un nouveau avec « Mot de passe oublié ».</p>
        <a href="/mot-de-passe-oublie" className={classeLien}>Faire une nouvelle demande</a>
      </CadreAuth>
    );
  }
  return (
    <CadreAuth titre={bienvenue ? "Bienvenue sur chiffrEDL" : "Nouveau mot de passe"}>
      <FormulaireReinitialisation jeton={jeton} longueurMin={LONGUEUR_MIN_MOT_DE_PASSE} bienvenue={bienvenue} />
    </CadreAuth>
  );
}
