import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { listerDossiers } from "@/src/dossiers/depot";
import { ListeDossiers } from "@/src/ui/liste-dossiers";
import { PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Corbeille" };

export default async function PageCorbeille() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const dossiers = await listerDossiers(session.agenceId, { rangement: "CORBEILLE" });
  return (
    <PageSimple titre="Corbeille" intro="Les dossiers supprimés restent ici 30 jours : vous pouvez les restaurer. Ensuite, ils sont effacés définitivement.">
      <section className="rounded-xl border bg-secondary p-5">
        <ListeDossiers dossiers={dossiers} filtre={false} rangement="CORBEILLE" />
      </section>
    </PageSimple>
  );
}
