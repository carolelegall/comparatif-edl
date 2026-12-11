"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MESSAGE_SESSION_PERDUE } from "@/src/ui/api-dossier";

export default function Connexion() {
  return (
    <Suspense>
      <FormulaireConnexion />
    </Suspense>
  );
}

function FormulaireConnexion() {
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
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <form onSubmit={soumettre} className="w-full max-w-sm space-y-4 rounded-lg border bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Connexion</h1>
        {sessionPerdue && <p role="status" data-testid="session-perdue" className="rounded bg-amber-50 p-3 text-sm text-amber-900">{MESSAGE_SESSION_PERDUE}</p>}
        <label className="block text-sm">
          Adresse e-mail
          <input name="email" type="email" required autoComplete="username" className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block text-sm">
          Mot de passe
          <input name="motDePasse" type="password" required autoComplete="current-password" className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        {erreur && <p role="alert" className="text-sm text-red-600">{erreur}</p>}
        <button disabled={envoi} className="w-full rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50" type="submit">
          Continuer
        </button>
      </form>
    </main>
  );
}
