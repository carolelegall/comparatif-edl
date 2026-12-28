"use client";

import { ArrowLeft, ImagePlus, Loader2, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { FormEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Valeurs = {
  nomCommercial: string | null; raisonSociale: string | null; formeJuridique: string | null; capital: string | null;
  adresse: string | null; telephone: string | null; emailContact: string | null; rcsVille: string | null;
  rcsNumero: string | null; siren: string | null; mentions: string | null;
};
type Champ = keyof Valeurs;
type Erreurs = Partial<Record<Champ, string>>;

const FORMES = ["SAS", "SASU", "SARL", "EURL", "SA", "SCI", "EI"];
const LOGO_MAX_OCTETS = 5 * 1024 * 1024;

/** « 732829320 » -> « 732 829 320 » pour l'affichage. */
const afficherSiren = (s: string | null) => (s ?? "").replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");

const classeZone =
  "flex w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

function Section({ titre, description, children }: { titre: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="gap-6 bg-secondary p-6 shadow-none sm:p-8">
      <div className="space-y-1">
        <h2 className="text-base font-semibold tracking-tight">{titre}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </Card>
  );
}

function Rubrique({ id, libelle, aide, erreur, className, children }: {
  id: string; libelle: string; aide?: string; erreur?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">{libelle}</label>
      {children}
      {aide && !erreur && <p id={`${id}-aide`} className="text-xs text-muted-foreground">{aide}</p>}
      {erreur && <p id={`${id}-erreur`} role="alert" className="text-xs font-medium text-destructive">{erreur}</p>}
    </div>
  );
}

export function FormulaireParametres({ nom, initial, logo: logoInitial }: { nom: string; initial: Valeurs; logo: string | null }) {
  const base = useId();
  const [v, setV] = useState<Record<Champ, string>>(() => ({
    ...Object.fromEntries(Object.entries(initial).map(([k, val]) => [k, val ?? ""])),
    siren: afficherSiren(initial.siren),
  }) as Record<Champ, string>);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [envoi, setEnvoi] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState("");
  const [logo, setLogo] = useState<string | null>(logoInitial);
  const [logoEnCours, setLogoEnCours] = useState(false);
  const [erreurLogo, setErreurLogo] = useState("");
  const selecteur = useRef<HTMLInputElement>(null);

  const id = (c: Champ) => `${base}-${c}`;
  const champ = (c: Champ) => ({
    id: id(c),
    value: v[c],
    onChange: (e: { target: { value: string } }) => setV((s) => ({ ...s, [c]: e.target.value })),
    "aria-invalid": erreurs[c] ? true : undefined,
    "aria-describedby": erreurs[c] ? `${id(c)}-erreur` : `${id(c)}-aide`,
    disabled: envoi,
    name: c,
  });

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreurs({});
    setErreurGlobale("");
    try {
      const rep = await fetch("/api/agence", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(v) });
      const json = await rep.json().catch(() => null);
      if (rep.ok) {
        setV((s) => ({ ...s, siren: afficherSiren(json.siren) }));
        toast.success("Paramètres enregistrés");
      } else if (json?.erreurs) {
        setErreurs(json.erreurs);
        setErreurGlobale("Certains champs sont à corriger.");
      } else {
        setErreurGlobale(json?.erreur ?? "L'enregistrement a échoué. Réessayez.");
      }
    } catch {
      setErreurGlobale("L'enregistrement a échoué. Vérifiez votre connexion et réessayez.");
    }
    setEnvoi(false);
  }

  async function changerLogo(f: File | undefined) {
    if (selecteur.current) selecteur.current.value = "";
    if (!f) return;
    setErreurLogo("");
    if (f.size > LOGO_MAX_OCTETS) return setErreurLogo("Logo trop volumineux (5 Mo maximum).");
    setLogoEnCours(true);
    try {
      const corps = new FormData();
      corps.append("fichier", f);
      const rep = await fetch("/api/agence/logo", { method: "POST", body: corps });
      const json = await rep.json().catch(() => null);
      if (rep.ok) {
        setLogo(json.logo);
        toast.success("Logo enregistré");
      } else setErreurLogo(json?.erreur ?? "Le logo n'a pas pu être enregistré. Réessayez.");
    } catch {
      setErreurLogo("L'envoi a échoué. Vérifiez votre connexion et réessayez.");
    }
    setLogoEnCours(false);
  }

  async function retirerLogo() {
    setErreurLogo("");
    setLogoEnCours(true);
    try {
      const rep = await fetch("/api/agence/logo", { method: "DELETE" });
      if (rep.ok) {
        setLogo(null);
        toast.success("Logo retiré");
      } else setErreurLogo("Le logo n'a pas pu être retiré. Réessayez.");
    } catch {
      setErreurLogo("La suppression a échoué. Vérifiez votre connexion et réessayez.");
    }
    setLogoEnCours(false);
  }

  return (
    <form onSubmit={enregistrer} className="mx-auto max-w-3xl space-y-8" noValidate>
      <div className="space-y-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Dossiers
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Paramètres de l&apos;agence</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ces informations figurent sur les documents que vous imprimez ou exportez en PDF. Tout est facultatif : ce qui est vide n&apos;apparaît pas.
          </p>
        </div>
      </div>

      <Section titre="Logo et nom" description="Affichés en haut de chaque document.">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div
            className="flex h-24 w-44 shrink-0 items-center justify-center rounded-lg border border-dashed bg-[linear-gradient(45deg,#f3f4f6_25%,transparent_25%,transparent_75%,#f3f4f6_75%),linear-gradient(45deg,#f3f4f6_25%,transparent_25%,transparent_75%,#f3f4f6_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px] p-3"
            data-testid="apercu-logo"
          >
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu servi par notre route authentifiée
              <img src={`/api/agence/logo?v=${encodeURIComponent(logo)}`} alt="Logo de l'agence" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
                <ImagePlus className="size-5" aria-hidden /> Aucun logo
              </span>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={logoEnCours} onClick={() => selecteur.current?.click()}>
                {logoEnCours ? <Loader2 className="animate-spin" aria-hidden /> : logo ? <RefreshCw aria-hidden /> : <ImagePlus aria-hidden />}
                {logo ? "Remplacer" : "Ajouter un logo"}
              </Button>
              {logo && (
                <Button type="button" variant="ghost" size="sm" disabled={logoEnCours} onClick={retirerLogo} className="text-muted-foreground hover:text-destructive">
                  <Trash2 aria-hidden /> Retirer
                </Button>
              )}
            </div>
            <input ref={selecteur} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Fichier du logo" tabIndex={-1} onChange={(e) => void changerLogo(e.target.files?.[0])} />
            <p className="text-xs text-muted-foreground">PNG ou JPEG, 5 Mo au maximum. Le logo est enregistré dès son choix.</p>
            {erreurLogo && <p role="alert" className="text-xs font-medium text-destructive">{erreurLogo}</p>}
          </div>
        </div>
        <Rubrique id={id("nomCommercial")} libelle="Nom commercial" aide={`Affiché à côté du logo. Si vide : « ${nom} ».`} erreur={erreurs.nomCommercial}>
          <Input {...champ("nomCommercial")} placeholder={nom} maxLength={120} autoComplete="organization" />
        </Rubrique>
      </Section>

      <Section titre="Identité légale" description="Reprise en pied de page, sur une ou deux lignes.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Rubrique id={id("raisonSociale")} libelle="Raison sociale" erreur={erreurs.raisonSociale} className="sm:col-span-2">
            <Input {...champ("raisonSociale")} maxLength={120} placeholder="Immobilière des Lilas" />
          </Rubrique>
          <Rubrique id={id("formeJuridique")} libelle="Forme juridique" erreur={erreurs.formeJuridique}>
            <Input {...champ("formeJuridique")} maxLength={60} list={`${base}-formes`} placeholder="SAS" autoComplete="off" />
            <datalist id={`${base}-formes`}>{FORMES.map((f) => <option key={f} value={f} />)}</datalist>
          </Rubrique>
          <Rubrique id={id("capital")} libelle="Capital" erreur={erreurs.capital}>
            <Input {...champ("capital")} maxLength={40} placeholder="10 000 €" />
          </Rubrique>
          <Rubrique id={id("rcsVille")} libelle="RCS : ville du greffe" erreur={erreurs.rcsVille}>
            <Input {...champ("rcsVille")} maxLength={60} placeholder="Nantes" />
          </Rubrique>
          <Rubrique id={id("rcsNumero")} libelle="RCS : numéro" erreur={erreurs.rcsNumero}>
            <Input {...champ("rcsNumero")} maxLength={30} placeholder="B 732 829 320" />
          </Rubrique>
          <Rubrique id={id("siren")} libelle="SIREN" aide="9 chiffres." erreur={erreurs.siren}>
            <Input {...champ("siren")} maxLength={20} inputMode="numeric" placeholder="732 829 320" autoComplete="off" />
          </Rubrique>
        </div>
      </Section>

      <Section titre="Coordonnées" description="Pour que le locataire puisse vous joindre.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Rubrique id={id("adresse")} libelle="Adresse" erreur={erreurs.adresse} className="sm:col-span-2">
            <textarea {...champ("adresse")} rows={2} maxLength={300} className={cn(classeZone, "resize-y")} placeholder={"12 rue des Lilas\n44000 Nantes"} autoComplete="street-address" />
          </Rubrique>
          <Rubrique id={id("telephone")} libelle="Téléphone" erreur={erreurs.telephone}>
            <Input {...champ("telephone")} type="tel" maxLength={30} placeholder="02 40 00 00 00" autoComplete="tel" />
          </Rubrique>
          <Rubrique id={id("emailContact")} libelle="E-mail de contact" erreur={erreurs.emailContact}>
            <Input {...champ("emailContact")} type="email" maxLength={120} placeholder="contact@agence.fr" autoComplete="email" />
          </Rubrique>
        </div>
      </Section>

      <Section titre="Mentions complémentaires" description="Texte libre affiché sous les informations ci-dessus : carte professionnelle, garantie financière, médiateur…">
        <Rubrique id={id("mentions")} libelle="Mentions" aide="500 caractères au maximum." erreur={erreurs.mentions}>
          <textarea {...champ("mentions")} rows={4} maxLength={500} className={cn(classeZone, "resize-y")} />
        </Rubrique>
      </Section>

      {erreurGlobale && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">{erreurGlobale}</p>
      )}
      <div>
        <Button type="submit" size="lg" disabled={envoi}>
          {envoi && <Loader2 className="animate-spin" aria-hidden />}
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
