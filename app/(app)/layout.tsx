import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { Entete } from "@/src/ui/entete";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <div className="min-h-screen">
      <Entete agenceNom={session.agenceNom} />
      <main className="mx-auto w-full max-w-5xl px-6 py-10">{children}</main>
    </div>
  );
}
