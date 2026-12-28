import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { listerDossiers } from "@/src/dossiers/depot";
import { ListeDossiers } from "@/src/ui/liste-dossiers";
import { PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Archives" };

export default async function PageArchives() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const dossiers = await listerDossiers(session.agenceId, { rangement: "ARCHIVES" });
  return (
    <PageSimple titre="Archives" intro="Les dossiers rangés hors de la liste principale. Ils restent consultables et peuvent être désarchivés.">
      <section className="rounded-xl border bg-secondary p-5">
        <ListeDossiers dossiers={dossiers} filtre={false} rangement="ARCHIVES" />
      </section>
    </PageSimple>
  );
}
