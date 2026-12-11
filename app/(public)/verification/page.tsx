"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function Verification() {
  const router = useRouter();
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setEnvoi(true);
    const f = new FormData(e.currentTarget);
    const rep = await fetch("/api/auth/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: f.get("code") }),
    }).catch(() => null);
    if (rep?.ok) {
      router.push("/");
      router.refresh();
      return;
    }
    const corps = await rep?.json().catch(() => null);
    setErreur(corps?.erreur ?? "Une erreur est survenue. Réessayez.");
    setEnvoi(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <form onSubmit={soumettre} className="w-full max-w-sm space-y-4 rounded-lg border bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Vérification</h1>
        <p className="text-sm text-gray-600">Saisissez le code à 6 chiffres reçu par e-mail (valable 10 minutes).</p>
        <label className="block text-sm">
          Code
          <input
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            className="mt-1 w-full rounded border px-3 py-2 text-center text-lg tracking-widest"
          />
        </label>
        {erreur && <p role="alert" className="text-sm text-red-600">{erreur}</p>}
        <button disabled={envoi} className="w-full rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50" type="submit">
          Valider
        </button>
        <a href="/connexion" className="block text-center text-sm text-gray-600 hover:underline">Recommencer</a>
      </form>
    </main>
  );
}
