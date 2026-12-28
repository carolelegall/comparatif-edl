"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MESSAGE_SESSION_PERDUE } from "@/src/ui/api-dossier";
import { CadreAuth, classeBouton, classeChamp, classeLien } from "@/src/ui/cadre-auth";

export function Connexion({ inscription }: { inscription: boolean }) {
  return (
    <Suspense>
      <FormulaireConnexion inscription={inscription} />
    </Suspense>
  );
}

function FormulaireConnexion({ inscription }: { inscription: boolean }) {
  const router = useRouter();
  const sessionPerdue = useSearchParams().get("raison") === "session";
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setEnvoi(true);
    const f = new FormData(e.currentTarget);
    const rep = await fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), motDePasse: f.get("motDePasse") }),
    }).catch(() => null);
    if (rep?.ok) return router.push("/verification");
    const corps = await rep?.json().catch(() => null);
    setErreur(corps?.erreur ?? "Une erreur est survenue. Réessayez.");
    setEnvoi(false);
  }

  return (
    <CadreAuth titre="Connexion">
      <form onSubmit={soumettre} className="space-y-4">
        {sessionPerdue && <p role="status" data-testid="session-perdue" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{MESSAGE_SESSION_PERDUE}</p>}
        <label className="block text-sm font-medium">
          Adresse e-mail
          <input name="email" type="email" required autoComplete="username" className={classeChamp} />
        </label>
        <label className="block text-sm font-medium">
          Mot de passe
          <input name="motDePasse" type="password" required autoComplete="current-password" className={classeChamp} />
        </label>
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
        <button disabled={envoi} className={classeBouton} type="submit">
          Continuer
        </button>
        <Link href="/mot-de-passe-oublie" className={classeLien}>Mot de passe oublié ?</Link>
        {inscription && <Link href="/inscription" className={classeLien}>Pas encore de compte ? Essai gratuit</Link>}
      </form>
    </CadreAuth>
  );
}
