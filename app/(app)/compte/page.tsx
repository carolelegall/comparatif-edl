import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { BientotDisponible, Bloc, PageSimple } from "@/src/ui/page-simple";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mon compte" };

export default async function PageCompte() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const agence = await prisma.agence.findUnique({ where: { id: session.agenceId }, select: { nom: true, email: true } });
  return (
    <PageSimple titre="Mon compte" intro="Vos identifiants de connexion et votre moyen de paiement.">
      <Bloc titre="Identifiants">
        <p><span className="text-muted-foreground">Compte : </span>{agence?.nom}</p>
        <p><span className="text-muted-foreground">Adresse e-mail de connexion : </span>{agence?.email}</p>
        <p className="flex flex-wrap items-center gap-2"><span className="text-muted-foreground">Changer de mot de passe :</span> <BientotDisponible /></p>
      </Bloc>
      <Bloc titre="Moyen de paiement">
        <p className="text-muted-foreground">Pendant la phase de test, l&apos;utilisation est gratuite : aucun moyen de paiement n&apos;est demandé.</p>
        <BientotDisponible />
      </Bloc>
    </PageSimple>
  );
}
