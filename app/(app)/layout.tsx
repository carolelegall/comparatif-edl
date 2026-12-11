import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { Entete } from "@/src/ui/entete";
import { MenuLateral } from "@/src/ui/menu-lateral";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <div className="group/app min-h-screen">
      <Entete agenceNom={session.agenceNom} />
      <div className="flex">
        <MenuLateral />
        <main className="mx-auto w-full min-w-0 max-w-6xl px-6 py-10 group-has-[[data-pleine-largeur]]/app:max-w-[88rem]">{children}</main>
      </div>
    </div>
  );
}
