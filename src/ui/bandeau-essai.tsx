import Link from "next/link";
import { ANALYSES_ESSAI, type EtatEssai } from "@/src/agence/essai";

/** Bandeau de l'essai gratuit (accueil) : analyses restantes, puis invitation à choisir un abonnement. */
export function BandeauEssai({ etat }: { etat: EtatEssai }) {
  if (!etat.essai) return null;
  const fini = etat.restantes === 0;
  return (
    <div role="status" data-testid="bandeau-essai" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${fini ? "border-amber-300 bg-amber-50 text-amber-950" : "bg-accent text-accent-foreground"}`}>
      <p>
        {fini
          ? `Votre essai gratuit est terminé : vous avez utilisé vos ${ANALYSES_ESSAI} analyses offertes. Choisissez un abonnement pour continuer.`
          : `Essai gratuit : il vous reste ${etat.restantes} analyse${etat.restantes > 1 ? "s" : ""} offerte${etat.restantes > 1 ? "s" : ""} sur ${ANALYSES_ESSAI}.`}
      </p>
      <Link href="/abonnement" className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:bg-primary/90">
        {fini ? "Choisir un abonnement" : "Voir les abonnements"}
      </Link>
    </div>
  );
}
