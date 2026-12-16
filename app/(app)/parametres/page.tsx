import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { lireIdentite } from "@/src/agence/identite";
import { sessionCourante } from "@/src/auth/session";
import { FormulaireParametres } from "@/src/ui/formulaire-parametres";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Paramètres de l'agence" };

export default async function PageParametres() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const identite = await lireIdentite(session.agenceId);
  if (!identite) notFound();
  const { logoCle, nom, ...champs } = identite;
  return (
    <div data-fond-blanc>
      <FormulaireParametres nom={nom} initial={champs} logo={logoCle ? logoCle.split("/").pop()! : null} />
    </div>
  );
}
