"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { CadreAuth, classeBouton, classeChamp, classeLien } from "@/src/ui/cadre-auth";

export default function Inscription() {
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [envoye, setEnvoye] = useState(false);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setEnvoi(true);
    const f = new FormData(e.currentTarget);
    const rep = await fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nom: f.get("nom"), email: f.get("email"), cgu: f.get("cgu") === "on" }),
    }).catch(() => null);
    setEnvoi(false);
    if (rep?.ok) return setEnvoye(true);
    const corps = await rep?.json().catch(() => null);
    setErreur(corps?.erreur ?? "Une erreur est survenue. Réessayez.");
  }

  return (
    <CadreAuth titre="Créer mon compte gratuit">
      {envoye ? (
        <div className="space-y-4">
          <p role="status" className="rounded-md bg-accent p-3 text-sm text-accent-foreground">
            C&apos;est presque fini : un e-mail vient de vous être envoyé avec un lien pour choisir votre mot de passe (valable 7 jours).
            Pensez à regarder dans vos courriers indésirables.
          </p>
          <Link href="/connexion" className={classeLien}>Aller à la connexion</Link>
        </div>
      ) : (
        <form onSubmit={soumettre} className="space-y-4">
          <p className="text-sm text-muted-foreground">5 analyses offertes, sans carte bancaire et sans engagement.</p>
          <label className="block text-sm font-medium">
            Votre nom ou celui de votre société
            <input name="nom" required minLength={2} maxLength={120} autoComplete="organization" className={classeChamp} />
          </label>
          <label className="block text-sm font-medium">
            Adresse e-mail
            <input name="email" type="email" required autoComplete="email" className={classeChamp} />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input name="cgu" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-primary" />
            <span>
              J&apos;accepte les <Link href="/cgu" target="_blank" className="underline">conditions d&apos;utilisation</Link> et la{" "}
              <Link href="/confidentialite" target="_blank" className="underline">politique de confidentialité</Link>.
            </span>
          </label>
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          <button disabled={envoi} className={classeBouton} type="submit">Créer mon compte</button>
          <Link href="/connexion" className={classeLien}>J&apos;ai déjà un compte</Link>
        </form>
      )}
    </CadreAuth>
  );
}
