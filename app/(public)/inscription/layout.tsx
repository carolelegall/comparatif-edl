import { redirect } from "next/navigation";
import { accesPublic } from "@/src/auth/acces-public";

export const dynamic = "force-dynamic";

/** Inscription fermée tant que INSCRIPTION_OUVERTE n'est pas activée (sauf prévisualisation par une administratrice). */
export default async function LayoutInscription({ children }: { children: React.ReactNode }) {
  if (!(await accesPublic())) redirect("/connexion");
  return children;
}
