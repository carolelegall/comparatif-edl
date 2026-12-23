"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { CadreAuth, classeBouton, classeChamp, classeLien } from "@/src/ui/cadre-auth";

export default function MotDePasseOublie() {
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [envoye, setEnvoye] = useState(false);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setEnvoi(true);
    const f = new FormData(e.currentTarget);
    const rep = await fetch("/api/auth/mot-de-passe-oublie", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: f.get("email") }),
    }).catch(() => null);
    setEnvoi(false);
    if (rep?.ok) return setEnvoye(true);
    const corps = await rep?.json().catch(() => null);
    setErreur(corps?.erreur ?? "Une erreur est survenue. Réessayez.");
  }

  return (
    <CadreAuth titre="Mot de passe oublié">
      {envoye ? (
        <div className="space-y-4">
          <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">
            Si cette adresse correspond à un compte, un e-mail vient de vous être envoyé avec un lien pour choisir un nouveau mot de passe.
            Le lien est valable 1 heure. Pensez à regarder dans vos courriers indésirables.
          </p>
          <Link href="/connexion" className={classeLien}>Retour à la connexion</Link>
        </div>
      ) : (
        <form onSubmit={soumettre} className="space-y-4">
          <p className="text-sm text-muted-foreground">Indiquez l&apos;adresse e-mail de votre compte : nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
          <label className="block text-sm font-medium">
            Adresse e-mail
            <input name="email" type="email" required autoComplete="username" className={classeChamp} />
          </label>
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          <button disabled={envoi} className={classeBouton} type="submit">Envoyer le lien</button>
          <Link href="/connexion" className={classeLien}>Retour à la connexion</Link>
        </form>
      )}
    </CadreAuth>
  );
}
