import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { compterCorbeille } from "@/src/dossiers/depot";
import { Entete } from "@/src/ui/entete";
import { MenuLateral } from "@/src/ui/menu-lateral";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  const corbeille = await compterCorbeille(session.agenceId);
  return (
    <div className="group/app flex min-h-screen">
      <MenuLateral agenceNom={session.agenceNom} corbeille={corbeille} administrateur={session.administrateur} />
      <div className="min-w-0 flex-1 group-has-[[data-fond-blanc]]/app:bg-card">
        <Entete agenceNom={session.agenceNom} />
        <main className="mx-auto w-full max-w-6xl px-6 py-8 md:px-8 group-has-[[data-pleine-largeur]]/app:max-w-[88rem]">{children}</main>
      </div>
    </div>
  );
}
