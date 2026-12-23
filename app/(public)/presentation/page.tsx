import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, FileDown, FileUp, ScanSearch, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { redirect } from "next/navigation";
import { LiensLegaux } from "@/src/ui/liens-legaux";
import { accesPublic } from "@/src/auth/acces-public";

export const metadata: Metadata = {
  title: "chiffrEDL — le chiffrage de vos états des lieux de sortie",
  description:
    "Déposez l'état des lieux d'entrée et celui de sortie : chiffrEDL compare chaque pièce, chiffre les réparations avec vos prix et applique la vétusté.",
};

export const dynamic = "force-dynamic";

const CONTACT = "contact@comparatif-edl.fr";
const INSCRIPTION = "/inscription";

const ETAPES = [
  {
    icone: FileUp,
    titre: "Déposez les deux états des lieux",
    texte: "L'état des lieux d'entrée et celui de sortie, en PDF, quel que soit le logiciel qui les a produits, même s'ils viennent de deux logiciels différents. Les photos sont reprises automatiquement.",
  },
  {
    icone: ScanSearch,
    titre: "L'IA compare pièce par pièce",
    texte: "Dégradations, ménage, détartrage, clés manquantes, points de sécurité : chaque écart est relevé, avec les photos d'entrée et de sortie côte à côte.",
  },
  {
    icone: SlidersHorizontal,
    titre: "Vous vérifiez et ajustez",
    texte: "Les prix viennent de votre bibliothèque et la vétusté est calculée automatiquement. Vous gardez la main : chaque ligne se modifie, s'ajoute ou se supprime.",
  },
  {
    icone: FileDown,
    titre: "Téléchargez le PDF",
    texte: "Un chiffrage estimatif clair pour le locataire, et un document à part pour le propriétaire avec sa part des travaux.",
  },
];

const ATOUTS = [
  "Un vrai gain de temps : le chiffrage en quelques minutes, sans relire les deux états des lieux ligne à ligne",
  "Moins d'oublis et d'erreurs : chaque élément de chaque pièce est comparé, les calculs se font tout seuls",
  "Un chiffrage plus difficile à contester : photos d'entrée et de sortie à l'appui, vétusté appliquée selon une grille",
  "Vos prix : une bibliothèque fournie dès l'inscription, à adapter à vos propres tarifs",
];

const classeBoutonPrincipal =
  "inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90";

/** Page de présentation publique : ce que voient les visiteurs non connectés en arrivant sur le site. */
export default async function Presentation() {
  if (!(await accesPublic())) redirect("/connexion");
  return (
    <div className="min-h-screen bg-background">
      <header className="bg-sidebar">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6 sm:py-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- petite image statique */}
          <img src="/marque/logo-chiffredl.jpg" alt="chiffrEDL" width={320} height={96} className="h-auto w-52 sm:w-72" />
          <Link href="/connexion" className="rounded-md border border-sidebar-foreground/30 px-3 py-1.5 text-sm text-sidebar-foreground hover:bg-sidebar-foreground/10">
            Se connecter
          </Link>
        </div>
      </header>

      <main>
        <section className="bg-sidebar pb-14 pt-8 text-sidebar-foreground">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Le chiffrage de vos états des lieux de sortie, en quelques minutes.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-sidebar-foreground/85 sm:text-lg">
              Déposez l&apos;état des lieux d&apos;entrée et celui de sortie : chiffrEDL compare chaque pièce, chiffre les réparations
              avec vos prix et applique la vétusté. Vous vérifiez, vous téléchargez le PDF.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href={INSCRIPTION} className="inline-flex items-center justify-center rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-primary shadow-sm transition-colors hover:bg-accent/90">
                Créer mon compte gratuit
              </Link>
              <span className="text-sm text-sidebar-foreground/75">5 analyses offertes, sans carte bancaire.</span>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6" aria-labelledby="comment">
          <h2 id="comment" className="text-2xl font-semibold tracking-tight">Comment ça marche</h2>
          <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ETAPES.map(({ icone: Icone, titre, texte }, i) => (
              <li key={titre} className="rounded-xl border bg-card p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
                  <Icone aria-hidden className="size-6 text-primary" />
                </div>
                <h3 className="mt-4 font-semibold">{titre}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{texte}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-card py-14" aria-labelledby="atouts">
          <div className="mx-auto grid max-w-5xl gap-8 px-4 sm:px-6 md:grid-cols-2 md:items-center">
            <div>
              <h2 id="atouts" className="text-2xl font-semibold tracking-tight">Que vous gériez un logement ou des centaines</h2>
              <p className="mt-3 text-muted-foreground">
                Agences, gestionnaires, propriétaires bailleurs, experts : chiffrEDL ne remplace pas votre logiciel d&apos;état des lieux,
                il s&apos;occupe de la partie la plus longue, le chiffrage des réparations locatives au départ du locataire. Il fonctionne avec les états des lieux de tous les logiciels, et même avec un état des lieux d&apos;entrée et un de sortie faits avec deux outils différents.
              </p>
            </div>
            <ul className="space-y-3">
              {ATOUTS.map((a) => (
                <li key={a} className="flex gap-3 rounded-lg bg-background px-4 py-3 text-sm">
                  <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-foreground" />
                  {a}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 text-center sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Essayez sur vos propres dossiers</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Créez votre compte en une minute : 5 analyses offertes, sans carte bancaire et sans engagement. Ensuite, choisissez l&apos;abonnement qui vous convient.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href={INSCRIPTION} className={classeBoutonPrincipal}>Créer mon compte gratuit</Link>
            <Link href="/connexion" className="inline-flex items-center justify-center rounded-md border bg-card px-5 py-2.5 text-sm font-medium hover:bg-accent">
              J&apos;ai déjà un compte
            </Link>
          </div>
          <p className="mx-auto mt-6 flex max-w-xl items-center justify-center gap-2 text-sm text-muted-foreground">
            <ShieldCheck aria-hidden className="size-4 shrink-0 text-accent-foreground" />
            Vos dossiers sont stockés en France, chez OVH, avec une connexion sécurisée et un code à chaque connexion.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Une question ? <a href={`mailto:${CONTACT}`} className="underline">{CONTACT}</a></p>
        </section>
      </main>

      <footer className="border-t py-6"><LiensLegaux /></footer>
    </div>
  );
}
