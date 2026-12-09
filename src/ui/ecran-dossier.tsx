"use client";

import { AlertTriangle, ArrowLeft, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { calculerRecap } from "@/src/domain/recap";
import type { DossierVue, EtatDossierVue, LigneVue, PhotoVue, RetenueVue } from "@/src/dossiers/vue";
import { appelerApi, envoiFichier, ErreurApi } from "./api-dossier";
import { AutresRetenues } from "./autres-retenues";
import { EnteteDossier } from "./entete-dossier";
import type { ActionsLigne } from "./ligne-imputation";
import type { Executer } from "./photos-ligne";
import { Recapitulatif } from "./recapitulatif";
import { SupprimerDossier } from "./supprimer-dossier";
import { TableauImputations } from "./tableau-imputations";

const STATUTS = {
  A_TRAITER: { libelle: "À traiter", variante: "outline" },
  EN_COURS: { libelle: "En cours", variante: "accent" },
  VALIDE: { libelle: "Validé", variante: "secondary" },
} as const;

const trier = (l: LigneVue[]) => [...l].sort((a, b) => a.ordrePiece - b.ordrePiece || a.ordre - b.ordre);

/**
 * Écran d'un dossier : l'état vient du serveur, chaque modification est envoyée à l'API puis remplacée par la
 * réponse du serveur (source de vérité). Le récapitulatif et les sous-totaux sont recalculés ici, à chaque rendu.
 */
export function EcranDossier({ initial }: { initial: EtatDossierVue }) {
  const router = useRouter();
  const [dossier, setDossier] = useState<DossierVue>(initial.dossier);
  const [lignes, setLignes] = useState<LigneVue[]>(initial.lignes);
  const [retenues, setRetenues] = useState<RetenueVue[]>(initial.retenues);
  const [enCours, setEnCours] = useState(0);
  const [enregistre, setEnregistre] = useState(false);
  const versions = useRef(new Map<string, number>());
  const lignesRef = useRef(lignes);
  lignesRef.current = lignes;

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

  const executer: Executer = async (action, silencieux = false) => {
    setEnCours((n) => n + 1);
    try {
      const valeur = await action();
      setEnregistre(true);
      return { ok: true, valeur };
    } catch (e) {
      const message = e instanceof ErreurApi ? e.message : "Une erreur est survenue.";
      if (!silencieux) toast.error(`L'enregistrement a échoué. ${message}`);
      return { ok: false, message };
    } finally {
      setEnCours((n) => n - 1);
    }
  };

  const remplacerLigne = (l: LigneVue) => setLignes((ls) => ls.map((x) => (x.id === l.id ? l : x)));
  const actions: ActionsLigne = {
    executer,
    onLigne: remplacerLigne,
    async modifier(id, corps, local) {
      const avant = lignesRef.current.find((l) => l.id === id);
      if (!avant) return;
      const version = (versions.current.get(id) ?? 0) + 1;
      versions.current.set(id, version);
      remplacerLigne({ ...avant, ...local });
      const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${id}`, { method: "PATCH", json: corps }));
      if (versions.current.get(id) !== version) return; // une modification plus récente de cette ligne est en route
      if (r.ok) remplacerLigne(r.valeur.ligne);
      else remplacerLigne(avant);
    },
    async supprimer(id) {
      const r = await executer(() => appelerApi(`/api/lignes/${id}`, { method: "DELETE" }));
      if (!r.ok) return;
      setLignes((ls) => ls.filter((x) => x.id !== id));
    },
    async joindreDevis(id, fichier) {
      const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${id}/devis`, { method: "POST", formData: envoiFichier(fichier) }));
      if (r.ok) remplacerLigne(r.valeur.ligne);
    },
  };

  async function ajouterLigne(piece: string) {
    const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/dossiers/${dossier.id}/lignes`, { method: "POST", json: { piece } }));
    if (r.ok) setLignes((ls) => trier([...ls, r.valeur.ligne]));
    return r.ok;
  }

  async function modifierEntete(corps: Record<string, unknown>, local: Partial<DossierVue>) {
    const avant = dossier;
    setDossier((d) => ({ ...d, ...local }));
    const r = await executer(() => appelerApi<{ dossier: DossierVue; lignes: LigneVue[] }>(`/api/dossiers/${dossier.id}`, { method: "PATCH", json: corps }));
    if (!r.ok) return setDossier(avant);
    setDossier((d) => ({ ...r.valeur.dossier, statut: d.statut }));
    if (r.valeur.lignes.length) {
      const maj = new Map(r.valeur.lignes.map((l) => [l.id, l]));
      setLignes((ls) => ls.map((l) => maj.get(l.id) ?? l));
    }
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
    if (r.ok) setDossier((d) => ({ ...d, statut: r.valeur.statut }));
  }

  async function supprimerDossier() {
    const r = await executer(() => appelerApi(`/api/dossiers/${dossier.id}`, { method: "DELETE" }));
    if (!r.ok) return;
    router.push("/");
    router.refresh();
  }

  const statut = STATUTS[dossier.statut];
  return (
    <div data-pleine-largeur className="space-y-6">
      <div className="space-y-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Dossiers
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{dossier.adresseLogement ?? "Adresse non renseignée"}</h1>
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

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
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
          <TableauImputations lignes={lignes} photosDossier={photosDossier} actions={actions} ajouterLigne={ajouterLigne} />
          <AutresRetenues retenues={retenues} ajouter={ajouterRetenue} supprimer={supprimerRetenue} />
          <SupprimerDossier supprimer={supprimerDossier} />
        </div>
        <Recapitulatif recap={recap} depotRenseigne={dossier.depotCentimes !== null} valide={dossier.statut === "VALIDE"} enCours={enCours > 0} onBasculer={basculerValidation} />
      </div>
    </div>
  );
}
