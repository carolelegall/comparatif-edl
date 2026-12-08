import { notFound } from "next/navigation";
import { sessionCourante } from "@/src/auth/session";
import { lireDossier } from "@/src/dossiers/depot";

// Page provisoire : remplacée par la fiche complète (tâche 11).
export default async function PageDossier({ params }: { params: Promise<{ id: string }> }) {
  const session = await sessionCourante();
  if (!session) return null;
  const { id } = await params;
  const dossier = await lireDossier(session.agenceId, id);
  if (!dossier) notFound();
  const pieces = [...new Set(dossier.lignes.map((l) => l.piece))];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{dossier.adresseLogement ?? "Dossier"}</h1>
      <p data-testid="nb-lignes">{dossier.lignes.length} lignes</p>
      <ul className="list-disc pl-5 text-sm">
        {pieces.map((p) => <li key={p}>{p}</li>)}
      </ul>
    </div>
  );
}
