import { redirect } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="flex items-center justify-between border-b bg-white px-6 py-3">
        <span className="font-medium">{session.agenceNom}</span>
        <form action="/api/auth/deconnexion" method="post">
          <button className="text-sm text-gray-600 hover:underline" type="submit">Se déconnecter</button>
        </form>
      </header>
      <main className="p-6">{children}</main>
    </div>
  );
}
