"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { classeBouton, classeChamp, classeLien } from "./cadre-auth";

export function FormulaireReinitialisation({ jeton, longueurMin, bienvenue = false }: { jeton: string; longueurMin: number; bienvenue?: boolean }) {
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState(false);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    const f = new FormData(e.currentTarget);
    const motDePasse = String(f.get("motDePasse") ?? "");
    if (motDePasse.length < longueurMin) return setErreur(`Le mot de passe doit contenir au moins ${longueurMin} caractères.`);
    if (motDePasse !== f.get("confirmation")) return setErreur("Les deux mots de passe ne sont pas identiques.");
    setEnvoi(true);
    const rep = await fetch("/api/auth/reinitialisation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jeton, motDePasse }),
    }).catch(() => null);
    setEnvoi(false);
    if (rep?.ok) return setFait(true);
    const corps = await rep?.json().catch(() => null);
    setErreur(corps?.erreur ?? "Une erreur est survenue. Réessayez.");
  }

  if (fait) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">{bienvenue ? "Votre mot de passe est enregistré. Vous pouvez vous connecter." : "Votre mot de passe est changé. Vous pouvez vous connecter avec le nouveau."}</p>
        <Link href="/connexion" className={classeBouton + " block text-center"}>Se connecter</Link>
      </div>
    );
  }
  return (
    <form onSubmit={soumettre} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {bienvenue ? "Votre compte est prêt : choisissez votre mot de passe" : "Choisissez un nouveau mot de passe"} (au moins {longueurMin} caractères).
        {!bienvenue && " Par sécurité, toutes vos sessions ouvertes seront fermées."}
      </p>
      <label className="block text-sm font-medium">
        Nouveau mot de passe
        <input name="motDePasse" type="password" required minLength={longueurMin} autoComplete="new-password" className={classeChamp} />
      </label>
      <label className="block text-sm font-medium">
        Confirmer le mot de passe
        <input name="confirmation" type="password" required minLength={longueurMin} autoComplete="new-password" className={classeChamp} />
      </label>
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      <button disabled={envoi} className={classeBouton} type="submit">Enregistrer</button>
      <Link href="/connexion" className={classeLien}>Retour à la connexion</Link>
    </form>
  );
}
