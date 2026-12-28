"use client";

import { Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CategorieVue, PosteVue } from "@/src/bibliotheque/edition";
import { formaterEuros } from "@/src/domain/nombres";
import { appelerApi, ErreurApi } from "./api-dossier";
import { centimesVersSaisie } from "./formats";

const normaliser = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const champ = "h-8 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

type Donnees = { postes: PosteVue[]; categories: CategorieVue[] };

/**
 * Bibliothèque de prix. Mode « agence » : l'agence fixe ses prix (le prix commun reste affiché et peut être rétabli)
 * et ajoute ses postes. Mode « commune » (administratrices) : les prix et libellés de la bibliothèque commune.
 */
export function EcranBibliotheque({ initial, mode }: { initial: Donnees; mode: "agence" | "commune" }) {
  const [donnees, setDonnees] = useState(initial);
  const [recherche, setRecherche] = useState("");
  const [domaine, setDomaine] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [seulementPropositions, setSeulementPropositions] = useState(false);
  const router = useRouter();
  const commune = mode === "commune";
  const postes = commune ? donnees.postes.filter((p) => !p.propre) : donnees.postes;
  const libelleCat = new Map(donnees.categories.map((c) => [c.code, c.libelle]));
  const domaines = useMemo(() => [...new Set(postes.map((p) => p.domaine))].sort((a, b) => a.localeCompare(b, "fr")), [postes]);
  const termes = normaliser(recherche).split(/\s+/).filter(Boolean);
  const propositions = commune ? [] : postes.filter((p) => p.proposition);
  const affiches = postes.filter(
    (p) =>
      (!seulementPropositions || p.proposition) &&
      (!domaine || p.domaine === domaine) &&
      termes.every((t) => normaliser(`${p.libelle} ${p.domaine} ${p.code}`).includes(t)),
  );

  const envoyer = async (corps: Record<string, unknown>, succes?: string) => {
    setEnCours(true);
    try {
      const r = await appelerApi<Donnees>("/api/bibliotheque", { method: "POST", json: corps });
      setDonnees((d) => ({ postes: r.postes ?? d.postes, categories: r.categories ?? d.categories }));
      if (succes) toast.success(succes);
      if (String(corps.action).endsWith("Proposition")) router.refresh(); // pastille du menu
      return true;
    } catch (e) {
      toast.error(e instanceof ErreurApi ? e.message : "L'enregistrement a échoué.");
      return false;
    } finally {
      setEnCours(false);
    }
  };
  const fixerPrix = (p: PosteVue, prix: string | null) =>
    commune ? envoyer({ action: "modifierPosteCommun", posteId: p.id, prix }) : envoyer({ action: "prix", posteId: p.id, prix });
  const fixerDevis = (p: PosteVue, surDevis: boolean | null) =>
    commune ? envoyer({ action: "modifierPosteCommun", posteId: p.id, surDevis }) : envoyer({ action: "prix", posteId: p.id, surDevis });

  return (
    <div className="space-y-4">
      {propositions.length > 0 && (
        <div role="status" data-testid="propositions" className="flex flex-wrap items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
          <p className="min-w-0 flex-1">
            <span className="font-semibold">{propositions.length} nouveau{propositions.length > 1 ? "x" : ""} prix proposé{propositions.length > 1 ? "s" : ""}</span>{" "}
            par chiffrEDL. Vous gardez vos tarifs tant que vous ne les acceptez pas.
          </p>
          <Button variant="outline" size="sm" onClick={() => setSeulementPropositions((v) => !v)}>
            {seulementPropositions ? "Voir tous les postes" : "Voir les propositions"}
          </Button>
          <Button variant="outline" size="sm" disabled={enCours} onClick={() => envoyer({ action: "refuserProposition" }, "Vos prix sont conservés.")}>Tout garder</Button>
          <Button size="sm" disabled={enCours} onClick={() => envoyer({ action: "accepterProposition" }, "Nouveaux prix acceptés.")}>Tout accepter</Button>
        </div>
      )}
      <NouveauPoste categories={donnees.categories} domaines={domaines} commune={commune} creer={(m) => envoyer({ action: commune ? "creerPosteCommun" : "creerPoste", ...m }, "Poste ajouté.")} />
      <section className="space-y-3 rounded-xl border bg-secondary p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un poste : rebouchage, serrure, ménage…" aria-label="Rechercher un poste" className="pl-9" />
          </div>
          <select aria-label="Domaine" className={cn(champ, "h-9")} value={domaine} onChange={(e) => setDomaine(e.target.value)}>
            <option value="">Tous les domaines</option>
            {domaines.map((d) => <option key={d}>{d}</option>)}
          </select>
          <p role="status" className="text-sm text-muted-foreground">{affiches.length} poste{affiches.length > 1 ? "s" : ""}</p>
        </div>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[840px] text-sm">
            <thead>
              <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="px-3 py-2 font-medium">Poste</th>
                <th scope="col" className="px-3 py-2 font-medium">Unité</th>
                <th scope="col" className="px-3 py-2 font-medium">Vétusté</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Prix TTC</th>
                <th scope="col" className="px-3 py-2 text-center font-medium">TVA</th>
                <th scope="col" className="px-3 py-2 text-center font-medium">Sur devis</th>
                <th scope="col" className="w-20 px-2 py-2"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {affiches.map((p) => (
                <LignePoste
                  key={p.id} p={p} commune={commune} categorie={libelleCat.get(p.categorieCode) ?? p.categorieCode} desactive={enCours}
                  fixerPrix={(prix) => fixerPrix(p, prix)} fixerDevis={(d) => fixerDevis(p, d)}
                  fixerTva={(tva) => envoyer({ action: "tva", posteId: p.id, tva, commune })}
                  retablir={() => envoyer({ action: "prix", posteId: p.id, prix: null, surDevis: null }, "Prix commun rétabli.")}
                  accepter={() => envoyer({ action: "accepterProposition", posteId: p.id }, "Nouveau prix accepté.")}
                  garder={() => envoyer({ action: "refuserProposition", posteId: p.id }, "Votre prix est conservé.")}
                  supprimer={() => envoyer({ action: commune ? "supprimerPosteCommun" : "supprimerPoste", posteId: p.id }, "Poste supprimé.")}
                  categories={donnees.categories}
                  modifier={(m) => envoyer({ action: commune ? "modifierPosteCommun" : "modifierPoste", posteId: p.id, ...m }, "Poste modifié.")}
                />
              ))}
              {affiches.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">Aucun poste ne correspond.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function LignePoste({
  p, commune, categorie, desactive, fixerPrix, fixerDevis, fixerTva, retablir, accepter, garder, supprimer, categories, modifier,
}: {
  p: PosteVue; commune: boolean; categorie: string; desactive: boolean;
  fixerPrix: (prix: string | null) => Promise<boolean>; fixerDevis: (d: boolean | null) => Promise<boolean>; fixerTva: (tva: number) => Promise<boolean>;
  retablir: () => void; accepter: () => void; garder: () => void; supprimer: () => void;
  categories: CategorieVue[]; modifier: (m: { libelle: string; domaine: string; unite: string; categorieCode: string }) => Promise<boolean>;
}) {
  const [edition, setEdition] = useState<{ libelle: string; domaine: string; unite: string; categorieCode: string } | null>(null);
  const [saisie, setSaisie] = useState<string | null>(null);
  const modifiable = commune || p.propre;
  const supprimable = (commune && !p.protege) || (!commune && p.propre);
  if (edition) {
    const enregistrer = async (e: FormEvent) => {
      e.preventDefault();
      if (await modifier(edition)) setEdition(null);
    };
    return (
      <tr data-testid="poste" className="border-b bg-secondary/40 align-top last:border-0">
        <td colSpan={6} className="px-3 py-3">
          <form onSubmit={enregistrer} aria-label={`Modifier le poste : ${p.libelle}`} className="grid gap-2 md:grid-cols-[2fr_1fr_0.6fr_1.4fr_auto]">
            <label className="space-y-0.5"><span className="text-[11px] text-muted-foreground">Libellé</span>
              <Input required value={edition.libelle} onChange={(e) => setEdition({ ...edition, libelle: e.target.value })} /></label>
            <label className="space-y-0.5"><span className="text-[11px] text-muted-foreground">Domaine</span>
              <Input required value={edition.domaine} onChange={(e) => setEdition({ ...edition, domaine: e.target.value })} /></label>
            <label className="space-y-0.5"><span className="text-[11px] text-muted-foreground">Unité</span>
              <Input required value={edition.unite} onChange={(e) => setEdition({ ...edition, unite: e.target.value })} /></label>
            <label className="space-y-0.5"><span className="text-[11px] text-muted-foreground">Vétusté</span>
              <select className={cn(champ, "h-9 w-full")} value={edition.categorieCode} onChange={(e) => setEdition({ ...edition, categorieCode: e.target.value })}>
                {categories.map((c) => <option key={c.code} value={c.code}>{c.libelle}</option>)}
              </select></label>
            <div className="flex items-end gap-1.5">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEdition(null)}>Annuler</Button>
              <Button type="submit" size="sm" disabled={desactive}>Enregistrer</Button>
            </div>
          </form>
        </td>
      </tr>
    );
  }
  const prix = !commune && p.prixAgence !== null ? p.prixAgence : p.prixCommun;
  const surDevis = !commune && p.surDevisAgence !== null ? p.surDevisAgence : p.surDevisCommun;
  const personnalise = !commune && !p.propre && (p.prixAgence !== null || p.surDevisAgence !== null);
  const tva = !commune && p.tvaAgence !== null ? p.tvaAgence : p.tvaCommun;
  const valider = async () => {
    if (saisie === null) return;
    if (saisie.trim() === "" || saisie === centimesVersSaisie(prix)) return setSaisie(null);
    if (await fixerPrix(saisie)) setSaisie(null);
  };
  return (
    <tr data-testid="poste" className={cn("border-b align-top last:border-0", personnalise && "bg-amber-50/60")}>
      <td className="px-3 py-2">
        <p className="font-medium">{p.libelle}</p>
        <p className="text-xs text-muted-foreground">{p.domaine}{p.propre && " · poste de votre agence"}</p>
      </td>
      <td className="px-3 py-2">{p.unite}</td>
      <td className="px-3 py-2 text-xs text-muted-foreground">{categorie}</td>
      <td className="px-3 py-2 text-right">
        {saisie === null ? (
          <button type="button" disabled={desactive} onClick={() => setSaisie(centimesVersSaisie(prix))} aria-label={`Modifier le prix : ${p.libelle}`}
            className="rounded px-1.5 py-0.5 tabular-nums outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40">
            {formaterEuros(prix)}
          </button>
        ) : (
          <input autoFocus inputMode="decimal" aria-label={`Prix : ${p.libelle}`} value={saisie} onChange={(e) => setSaisie(e.target.value)} onBlur={valider}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void valider(); } if (e.key === "Escape") setSaisie(null); }}
            className={cn(champ, "w-24 text-right")} />
        )}
        <p className="px-1.5 text-[11px] text-muted-foreground tabular-nums" data-testid="prix-ht">HT : {formaterEuros(Math.round(prix / (1 + tva / 100)))}</p>
        {personnalise && p.prixAgence !== null && !p.proposition && <p className="px-1.5 text-[11px] text-muted-foreground">commun : {formaterEuros(p.prixCommun)}</p>}
        {!commune && p.proposition && (
          <div data-testid="proposition" className="mt-1 space-y-1 rounded-md bg-sky-50 px-2 py-1.5 text-left text-xs text-sky-950">
            <p>Nouveau prix proposé : <strong className="tabular-nums">{formaterEuros(p.proposition.prix)}</strong>{p.proposition.surDevis ? " (sur devis)" : ""}</p>
            <div className="flex gap-1.5">
              <button type="button" disabled={desactive} onClick={accepter} aria-label={`Accepter le nouveau prix : ${p.libelle}`} className="rounded bg-primary px-2 py-0.5 font-medium text-primary-foreground hover:bg-primary/90">Accepter</button>
              <button type="button" disabled={desactive} onClick={garder} aria-label={`Garder mon prix : ${p.libelle}`} className="rounded border bg-card px-2 py-0.5 font-medium hover:bg-muted">Garder mon prix</button>
            </div>
          </div>
        )}
      </td>
      <td className="px-3 py-2 text-center">
        <select aria-label={`TVA : ${p.libelle}`} value={tva} disabled={desactive} onChange={(e) => void fixerTva(Number(e.target.value))}
          className={cn(champ, "h-8 w-[4.5rem] px-1 text-center")}>
          {[0, 10, 20].map((t) => <option key={t} value={t}>{t} %</option>)}
        </select>
        {!commune && !p.propre && p.tvaAgence !== null && <p className="text-[11px] text-muted-foreground">commune : {p.tvaCommun} %</p>}
      </td>
      <td className="px-3 py-2 text-center">
        <input type="checkbox" checked={surDevis} disabled={desactive} onChange={(e) => fixerDevis(e.target.checked)} aria-label={`Sur devis : ${p.libelle}`} className="size-4 accent-[var(--primary)]" />
      </td>
      <td className="px-2 py-1.5">
        {personnalise && (
          <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" disabled={desactive} title="Rétablir le prix commun"
            aria-label={`Rétablir le prix commun : ${p.libelle}`} onClick={retablir}>
            <RotateCcw aria-hidden />
          </Button>
        )}
        <div className="flex">
          {modifiable && (
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" disabled={desactive} title="Modifier le poste"
              aria-label={`Modifier le poste : ${p.libelle}`} onClick={() => setEdition({ libelle: p.libelle, domaine: p.domaine, unite: p.unite, categorieCode: p.categorieCode })}>
              <Pencil aria-hidden />
            </Button>
          )}
          {supprimable && (
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" disabled={desactive} title="Supprimer le poste"
              aria-label={`Supprimer le poste : ${p.libelle}`}
              onClick={() => { if (window.confirm(commune ? `Retirer « ${p.libelle} » de la bibliothèque commune pour toutes les agences ?` : `Supprimer « ${p.libelle} » ?`)) supprimer(); }}>
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

function NouveauPoste({
  categories, domaines, commune, creer,
}: {
  categories: CategorieVue[]; domaines: string[]; commune: boolean; creer: (m: Record<string, unknown>) => Promise<boolean>;
}) {
  const [ouvert, setOuvert] = useState(false);
  const vide = { libelle: "", domaine: "", unite: "u", prix: "", surDevis: false, categorieCode: categories.find((c) => c.code === "DEFAUT")?.code ?? categories[0]?.code ?? "" };
  const [m, setM] = useState(vide);
  if (!ouvert) {
    return (
      <Button variant="outline" onClick={() => setOuvert(true)}>
        <Plus aria-hidden /> {commune ? "Ajouter un poste commun" : "Ajouter un poste à ma bibliothèque"}
      </Button>
    );
  }
  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (await creer({ ...m, prix: m.prix || "0" })) { setM(vide); setOuvert(false); }
  };
  return (
    <form onSubmit={soumettre} aria-label="Nouveau poste" className="grid gap-3 rounded-xl border bg-secondary p-4 md:grid-cols-6">
      <label className="space-y-1 md:col-span-2"><span className="text-xs font-medium">Libellé</span>
        <Input required value={m.libelle} onChange={(e) => setM({ ...m, libelle: e.target.value })} placeholder="ex. Remplacement de porte de garage" /></label>
      <label className="space-y-1"><span className="text-xs font-medium">Domaine</span>
        <Input required list="domaines-bibliotheque" value={m.domaine} onChange={(e) => setM({ ...m, domaine: e.target.value })} />
        <datalist id="domaines-bibliotheque">{domaines.map((d) => <option key={d} value={d} />)}</datalist></label>
      <label className="space-y-1"><span className="text-xs font-medium">Unité</span>
        <Input required value={m.unite} onChange={(e) => setM({ ...m, unite: e.target.value })} placeholder="u, m², h, forfait" /></label>
      <label className="space-y-1"><span className="text-xs font-medium">Prix TTC (€)</span>
        <Input inputMode="decimal" value={m.prix} onChange={(e) => setM({ ...m, prix: e.target.value })} placeholder="0,00" /></label>
      <label className="space-y-1"><span className="text-xs font-medium">Vétusté</span>
        <select className={cn(champ, "h-9 w-full")} value={m.categorieCode} onChange={(e) => setM({ ...m, categorieCode: e.target.value })}>
          {categories.map((c) => <option key={c.code} value={c.code}>{c.libelle}</option>)}
        </select></label>
      <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={m.surDevis} onChange={(e) => setM({ ...m, surDevis: e.target.checked })} className="size-4" /> Sur devis par défaut</label>
      <div className="flex gap-2 md:col-span-4 md:justify-end">
        <Button type="button" variant="ghost" onClick={() => setOuvert(false)}>Annuler</Button>
        <Button type="submit">Ajouter</Button>
      </div>
    </form>
  );
}
