"use client";

import { AlertTriangle, ArrowLeft, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { calculerRecap } from "@/src/domain/recap";
import type { DossierVue, EtatDossierVue, LigneVue, PhotoVue, RetenueVue } from "@/src/dossiers/vue";
import { appelerApi, envoiFichier, ErreurApi } from "./api-dossier";
import { afficher, creerSuivi, demarrer, echouer, imposer, reussir, type Suivi } from "./suivi-optimiste";
import { AutresRetenues } from "./autres-retenues";
import { EnteteDossier } from "./entete-dossier";
import type { ActionsLigne } from "./ligne-imputation";
import type { Executer } from "./photos-ligne";
import { PointsSecurite } from "./points-securite";
import { Recapitulatif } from "./recapitulatif";
import { SupprimerDossier } from "./supprimer-dossier";
import { TableauImputations, type PosteChoix } from "./tableau-imputations";

const STATUTS = {
  A_TRAITER: { libelle: "Créé", variante: "outline" },
  EN_COURS: { libelle: "En cours", variante: "accent" },
  VALIDE: { libelle: "Validé", variante: "secondary" },
} as const;

const trier2 = (l: Suivi<LigneVue>[]) => [...l].sort((a, b) => a.confirme.ordrePiece - b.confirme.ordrePiece || a.confirme.ordre - b.confirme.ordre);

/**
 * Écran d'un dossier : l'état vient du serveur, chaque modification est envoyée à l'API puis remplacée par la
 * réponse du serveur (source de vérité). Le récapitulatif et les sous-totaux sont recalculés ici, à chaque rendu.
 */
export function EcranDossier({ initial, empreinte, postes = [] }: { initial: EtatDossierVue; empreinte: string; postes?: PosteChoix[] }) {
  const router = useRouter();
  // À chaque ouverture (y compris par le bouton « retour », qui réaffiche une copie ancienne de la page) : relire le
  // serveur, pour ne jamais montrer un dossier dépassé (lignes ajoutées ou modifiées ensuite).
  useEffect(() => {
    const verifier = async () => {
      const avant = sequence.current;
      try {
        const rep = await fetch(`/api/dossiers/${initial.dossier.id}/empreinte`, { cache: "no-store" });
        if (!rep.ok) return; // session perdue, réseau : la prochaine modification le signalera
        const { empreinte: actuelle } = (await rep.json()) as { empreinte: string };
        // Copie dépassée, et aucune modification faite entre-temps sur cet écran : recharger l'état à jour.
        if (actuelle !== empreinte && sequence.current === avant) router.refresh();
      } catch {
        /* hors ligne : rien à faire */
      }
    };
    void verifier();
    const auRetour = (e: PageTransitionEvent) => { if (e.persisted) void verifier(); };
    window.addEventListener("pageshow", auRetour);
    return () => window.removeEventListener("pageshow", auRetour);
  }, [router, initial.dossier.id, empreinte]);
  const [suiviDossier, setSuiviDossier] = useState(() => creerSuivi<DossierVue>(initial.dossier));
  const [suivis, setSuivis] = useState(() => initial.lignes.map((l) => creerSuivi<LigneVue>(l)));
  const dossier = afficher(suiviDossier);
  const lignes = useMemo(() => suivis.map((s) => afficher(s)), [suivis]);
  const sequence = useRef(0); // numéro croissant de chaque requête de modification
  const suivreLigne = (id: string, f: (s: Suivi<LigneVue>) => Suivi<LigneVue>) =>
    setSuivis((ss) => ss.map((s) => (s.confirme.id === id ? f(s) : s)));
  const [retenues, setRetenues] = useState<RetenueVue[]>(initial.retenues);
  const [enCours, setEnCours] = useState(0);
  const [enregistre, setEnregistre] = useState(false);

  const recap = useMemo(
    () => calculerRecap({ lignes, autresRetenuesCentimes: retenues.map((r) => r.montantCentimes), depotCentimes: dossier.depotCentimes }),
    [lignes, retenues, dossier.depotCentimes],
  );

  // Photos du dossier : celles des EDL, plus les importées tant qu'une ligne les utilise.
  const photosDossier = useMemo(() => {
    const utilisees = new Set(lignes.flatMap((l) => l.photos.map((p) => p.id)));
    const base = initial.photos.filter((p) => !p.importee || utilisees.has(p.id));
    const connues = new Set(base.map((p) => p.id));
    const nouvelles = new Map<string, PhotoVue>();
    for (const l of lignes) for (const p of l.photos) if (!connues.has(p.id)) nouvelles.set(p.id, p);
    return [...base, ...nouvelles.values()];
  }, [lignes, initial.photos]);

  // Enregistrements en vol (compteur synchrone, lisible hors rendu) : le PDF attend qu'ils soient terminés.
  const envol = useRef(0);
  const auRepos = useRef<(() => void)[]>([]);
  const attendreEnregistrements = async () => {
    await new Promise((r) => setTimeout(r, 0)); // laisse partir l'enregistrement d'une valeur validée par ce même clic
    if (envol.current === 0) return;
    await new Promise<void>((r) => auRepos.current.push(r));
  };

  const executer: Executer = async (action, silencieux = false) => {
    sequence.current++; // toute action compte : la vérification à l'ouverture ne recharge pas par-dessus
    envol.current++;
    setEnCours((n) => n + 1);
    try {
      const valeur = await action();
      setEnregistre(true);
      return { ok: true, valeur };
    } catch (e) {
      const message = e instanceof ErreurApi ? e.message : "Une erreur est survenue.";
      if (!silencieux && !(e instanceof ErreurApi && e.status === 401)) toast.error(`L'enregistrement a échoué. ${message}`);
      return { ok: false, message };
    } finally {
      setEnCours((n) => n - 1);
      if (--envol.current === 0) auRepos.current.splice(0).forEach((r) => r());
    }
  };

  const remplacerLigne = (l: LigneVue) => { const n = ++sequence.current; suivreLigne(l.id, (s) => imposer(s, n, l)); };
  const actions: ActionsLigne = {
    executer,
    onLigne: remplacerLigne,
    async modifier(id, corps, local) {
      const n = ++sequence.current;
      suivreLigne(id, (s) => demarrer(s, n, local));
      const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${id}`, { method: "PATCH", json: corps }));
      suivreLigne(id, (s) => (r.ok ? reussir(s, n, r.valeur.ligne) : echouer(s, n))); // échec : retour à la version enregistrée
    },
    async supprimer(id) {
      const r = await executer(() => appelerApi(`/api/lignes/${id}`, { method: "DELETE" }));
      if (!r.ok) return;
      setSuivis((ss) => ss.filter((s) => s.confirme.id !== id));
    },
    async deplacer(id, cible) {
      const r = await executer(() => appelerApi<{ lignes: LigneVue[] }>(`/api/lignes/${id}/deplacer`, { method: "POST", json: cible }));
      if (!r.ok) return;
      for (const l of r.valeur.lignes) remplacerLigne(l);
      setSuivis((ss) => trier2(ss));
    },
    pieces: [...new Set(lignes.map((l) => l.piece))],
    async joindreDevis(id, fichier) {
      const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${id}/devis`, { method: "POST", formData: envoiFichier(fichier) }));
      if (r.ok) remplacerLigne(r.valeur.ligne);
    },
  };

  async function ajouterLigne(piece: string, options: { posteId?: string; element?: string } = {}) {
    const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/dossiers/${dossier.id}/lignes`, { method: "POST", json: { piece, ...options } }));
    if (r.ok) setSuivis((ss) => trier2([...ss, creerSuivi(r.valeur.ligne)]));
    return r.ok;
  }

  async function modifierEntete(corps: Record<string, unknown>, local: Partial<DossierVue>) {
    const n = ++sequence.current;
    setSuiviDossier((s) => demarrer(s, n, local));
    const r = await executer(() => appelerApi<{ dossier: DossierVue; lignes: LigneVue[] }>(`/api/dossiers/${dossier.id}`, { method: "PATCH", json: corps }));
    setSuiviDossier((s) => (r.ok ? reussir(s, n, r.valeur.dossier) : echouer(s, n)));
    if (r.ok) for (const l of r.valeur.lignes) remplacerLigne(l);
  }

  async function ajouterRetenue(libelle: string, montant: string) {
    const r = await executer(() => appelerApi<{ retenue: RetenueVue }>(`/api/dossiers/${dossier.id}/retenues`, { method: "POST", json: { libelle, montant } }));
    if (r.ok) setRetenues((rs) => [...rs, r.valeur.retenue]);
    return r.ok;
  }
  async function supprimerRetenue(id: string) {
    const r = await executer(() => appelerApi(`/api/dossiers/${dossier.id}/retenues?retenueId=${id}`, { method: "DELETE" }));
    if (r.ok) setRetenues((rs) => rs.filter((x) => x.id !== id));
  }

  async function basculerValidation() {
    const r = await executer(() => appelerApi<{ statut: DossierVue["statut"] }>(`/api/dossiers/${dossier.id}/validation`, { method: "POST" }));
    if (r.ok) setSuiviDossier((s) => imposer(s, ++sequence.current, { ...s.confirme, statut: r.valeur.statut }));
  }

  async function supprimerDossier() {
    const r = await executer(() => appelerApi(`/api/dossiers/${dossier.id}`, { method: "DELETE" }));
    if (!r.ok) return;
    router.push("/");
    router.refresh();
  }

  const statut = STATUTS[dossier.statut];
  return (
    <div data-pleine-largeur data-fond-blanc className="space-y-6">
      <div className="space-y-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Dossiers
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{dossier.nom ?? dossier.adresseLogement ?? "Adresse non renseignée"}</h1>
          <Badge data-testid="statut" variant={statut.variante}>{statut.libelle}</Badge>
          <p aria-live="polite" className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            {enCours > 0 ? (
              <><Loader2 className="size-3.5 animate-spin" aria-hidden /> Enregistrement…</>
            ) : enregistre ? (
              <><Check className="size-3.5 text-primary" aria-hidden /> Enregistré</>
            ) : null}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="min-w-0 space-y-6">
          <EnteteDossier dossier={dossier} modifier={modifierEntete} />
          {dossier.avertissements.length > 0 && (
            <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <ul className="space-y-1">
                {dossier.avertissements.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </div>
          )}
          <PointsSecurite
            dossierId={dossier.id} initial={initial.securite} lignesIds={new Set(lignes.map((l) => l.id))} executer={executer}
            pieces={[...new Set(lignes.map((l) => l.piece))]} avantPdf={attendreEnregistrements}
            onLigneAjoutee={(l) => setSuivis((ss) => trier2([...ss, creerSuivi(l)]))}
          />
          <TableauImputations lignes={lignes} photosDossier={photosDossier} actions={actions} ajouterLigne={ajouterLigne} postes={postes} />
          <AutresRetenues retenues={retenues} ajouter={ajouterRetenue} supprimer={supprimerRetenue} />
          <SupprimerDossier supprimer={supprimerDossier} />
        </div>
        <Recapitulatif dossierId={dossier.id} recap={recap} depotRenseigne={dossier.depotCentimes !== null} valide={dossier.statut === "VALIDE"} enCours={enCours > 0} onBasculer={basculerValidation} avantPdf={attendreEnregistrements} />
      </div>
    </div>
  );
}
