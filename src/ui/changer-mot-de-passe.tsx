"use client";

import { Loader2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** « Mon compte » : changer de mot de passe (les autres appareils connectés sont déconnectés). */
export function ChangerMotDePasse({ longueurMin }: { longueurMin: number }) {
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setSucces(false);
    const formulaire = e.currentTarget;
    const f = new FormData(formulaire);
    const nouveau = String(f.get("nouveau") ?? "");
    if (nouveau.length < longueurMin) return setErreur(`Le nouveau mot de passe doit contenir au moins ${longueurMin} caractères.`);
    if (nouveau !== f.get("confirmation")) return setErreur("Les deux nouveaux mots de passe ne sont pas identiques.");
    setEnvoi(true);
    const rep = await fetch("/api/compte/mot-de-passe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actuel: f.get("actuel"), nouveau }),
    }).catch(() => null);
    setEnvoi(false);
    if (rep?.status === 401) return window.location.assign("/connexion?raison=session");
    if (rep?.ok) {
      formulaire.reset();
      return setSucces(true);
    }
    const corps = await rep?.json().catch(() => null);
    setErreur(corps?.erreur ?? "Une erreur est survenue. Réessayez.");
  }

  const champ = (nom: string, libelle: string, auto: string) => (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{libelle}</span>
      <Input name={nom} type="password" required autoComplete={auto} maxLength={200} />
    </label>
  );

  return (
    <form onSubmit={soumettre} className="max-w-sm space-y-3">
      {champ("actuel", "Mot de passe actuel", "current-password")}
      {champ("nouveau", `Nouveau mot de passe (${longueurMin} caractères minimum)`, "new-password")}
      {champ("confirmation", "Confirmer le nouveau mot de passe", "new-password")}
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      {succes && <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">Mot de passe changé. Vos autres appareils ont été déconnectés.</p>}
      <Button type="submit" disabled={envoi}>{envoi && <Loader2 className="animate-spin" aria-hidden />} Changer le mot de passe</Button>
    </form>
  );
}
