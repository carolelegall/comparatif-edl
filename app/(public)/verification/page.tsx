"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CadreAuth, classeBouton, classeChamp, classeLien } from "@/src/ui/cadre-auth";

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
    <CadreAuth titre="Vérification">
      <form onSubmit={soumettre} className="space-y-4">
        <p className="text-sm text-muted-foreground">Saisissez le code à 6 chiffres reçu par e-mail (valable 10 minutes). Pensez à regarder dans vos courriers indésirables.</p>
        <label className="block text-sm font-medium">
          Code
          <input
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            className={`${classeChamp} text-center text-lg tracking-widest`}
          />
        </label>
        {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
        <button disabled={envoi} className={classeBouton} type="submit">
          Valider
        </button>
        <a href="/connexion" className={classeLien}>Recommencer</a>
      </form>
    </CadreAuth>
  );
}
