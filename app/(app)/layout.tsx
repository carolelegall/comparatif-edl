import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { prisma } from "@/src/db";
import { compterCorbeille } from "@/src/dossiers/depot";
import { Entete } from "@/src/ui/entete";
import { MenuLateral } from "@/src/ui/menu-lateral";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const [corbeille, propositions, propositionsVetuste] = await Promise.all([
    compterCorbeille(session.agenceId),
    prisma.prixAgence.count({ where: { agenceId: session.agenceId, propositionLe: { not: null } } }),
    prisma.vetusteAgence.count({ where: { agenceId: session.agenceId, propositionLe: { not: null } } }),
  ]);
  return (
    <div className="group/app flex min-h-screen">
      <MenuLateral agenceNom={session.agenceNom} corbeille={corbeille} propositions={propositions} propositionsVetuste={propositionsVetuste} administrateur={session.administrateur} />
      <div className="min-w-0 flex-1 group-has-[[data-fond-blanc]]/app:bg-card">
        <Entete agenceNom={session.agenceNom} />
        <main className="mx-auto w-full max-w-6xl px-6 py-8 md:px-8 group-has-[[data-pleine-largeur]]/app:max-w-[88rem]">{children}</main>
      </div>
    </div>
  );
}
