"use client";

import { Check, Download, Loader2, Plus, Printer, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ALTERATIONS_SECURITE, CATEGORIES_SECURITE } from "@/src/dossiers/points-securite";
import type { LigneVue, PointSecuriteVue } from "@/src/dossiers/vue";
import { appelerApi } from "./api-dossier";
import type { Executer } from "./photos-ligne";
import { telechargerPdf } from "./telecharger-pdf";

const champ =
  "h-8 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

type Modif = { commentaire?: string; alterations?: string[]; categorie?: string; piece?: string };

/**
 * Encadré orangé « Points de sécurité » : les points repérés par l'analyse, et ceux que l'agence ajoute (catégorie,
 * localisation). Pour chacun : constats à cocher (plusieurs possibles), commentaire, et « Ajouter au tableau » quand le
 * locataire est en cause ; le point reste affiché.
 */
export function PointsSecurite({
  dossierId,
  initial,
  lignesIds,
  pieces,
  executer,
  onLigneAjoutee,
  avantPdf,
}: {
  dossierId: string;
  initial: PointSecuriteVue[];
  lignesIds: Set<string>;
  pieces: string[];
  executer: Executer;
  onLigneAjoutee: (l: LigneVue) => void;
  /** Attend la fin des enregistrements en cours (un commentaire validé par le clic sur le bouton). */
  avantPdf: () => Promise<void>;
}) {
  const id = useId();
  const [pdfEnCours, setPdfEnCours] = useState(false);
  const pdf = async () => {
    setPdfEnCours(true);
    try {
      await avantPdf();
      const erreur = await telechargerPdf(dossierId, "securite");
      if (erreur) toast.error(erreur);
    } finally {
      setPdfEnCours(false);
    }
  };
  const [points, setPoints] = useState(initial);
  const api = <T,>(json: Record<string, unknown>) => executer(() => appelerApi<T>(`/api/dossiers/${dossierId}/securite`, { method: "POST", json }));

  const remplacer = (p: PointSecuriteVue) => setPoints((ps) => ps.map((x) => (x.cle === p.cle ? p : x)));
  const modifier = async (p: PointSecuriteVue, m: Modif) => {
    remplacer({ ...p, ...m, ...(m.categorie && { element: m.categorie }) });
    const r = await api<{ point: PointSecuriteVue }>({ action: "modifier", cle: p.cle, ...m });
    remplacer(r.ok ? r.valeur.point : p);
  };
  const ajouterAuTableau = async (p: PointSecuriteVue) => {
    const r = await api<{ point: PointSecuriteVue; ligne: LigneVue }>({ action: "ajouterAuTableau", cle: p.cle });
    if (!r.ok) return;
    remplacer(r.valeur.point);
    onLigneAjoutee(r.valeur.ligne);
  };
  const supprimer = async (p: PointSecuriteVue) => {
    const r = await api({ action: "supprimer", cle: p.cle });
    if (r.ok) setPoints((ps) => ps.filter((x) => x.cle !== p.cle));
  };
  const creer = async (m: { categorie: string; piece: string }) => {
    const r = await api<{ point: PointSecuriteVue }>({ action: "creer", ...m });
    if (r.ok) setPoints((ps) => [...ps, r.valeur.point]);
    return r.ok;
  };

  return (
    <section aria-labelledby="titre-securite" data-testid="points-securite" className="space-y-3 rounded-xl border border-l-4 border-orange-300 border-l-orange-500 bg-orange-100 p-5 text-sm">
      <div className="flex flex-wrap items-start gap-3">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-orange-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="titre-securite" className="font-semibold text-orange-950">Points de sécurité</h2>
          <p className="text-orange-900">
            {points.length === 0
              ? "Aucun point repéré par l'analyse. Ajoutez-en si besoin."
              : "À signaler au propriétaire. Ajoutez un point au tableau seulement si le locataire est en cause."}
          </p>
        </div>
        {points.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={`/dossiers/${dossierId}/imprimer?document=securite&imprimer=1`} target="_blank" rel="noreferrer">
                <Printer aria-hidden /> Imprimer
              </a>
            </Button>
            <Button variant="outline" size="sm" onClick={pdf} disabled={pdfEnCours}>
              {pdfEnCours ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
              {pdfEnCours ? "Préparation…" : "PDF pour le propriétaire"}
            </Button>
          </div>
        )}
      </div>
      {points.length > 0 && (
        <ul className="space-y-2">
          {points.map((p) => (
            <Point
              key={p.cle} point={p} listePieces={`${id}-pieces`} ajoute={!!p.ligneId && lignesIds.has(p.ligneId)}
              modifier={(m) => modifier(p, m)} ajouterAuTableau={() => ajouterAuTableau(p)} supprimer={() => supprimer(p)}
            />
          ))}
        </ul>
      )}
      <datalist id={`${id}-pieces`}>{pieces.map((p) => <option key={p} value={p} />)}</datalist>
      <NouveauPoint listePieces={`${id}-pieces`} creer={creer} />
    </section>
  );
}

function NouveauPoint({ listePieces, creer }: { listePieces: string; creer: (m: { categorie: string; piece: string }) => Promise<boolean> }) {
  const [ouvert, setOuvert] = useState(false);
  const [categorie, setCategorie] = useState<string>(CATEGORIES_SECURITE[0]);
  const [piece, setPiece] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  if (!ouvert) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOuvert(true)}>
        <Plus aria-hidden /> Ajouter un point de sécurité
      </Button>
    );
  }
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (!piece.trim()) return setErreur("Indiquez la localisation (pièce).");
    if (await creer({ categorie, piece: piece.trim() })) { setPiece(""); setErreur(null); setOuvert(false); }
  };
  return (
    <form onSubmit={valider} aria-label="Nouveau point de sécurité" className="flex flex-wrap items-end gap-2 rounded-lg border border-orange-200 bg-card p-3">
      <label className="space-y-1">
        <span className="block text-xs font-medium">Catégorie</span>
        <select className={champ} value={categorie} onChange={(e) => setCategorie(e.target.value)}>
          {CATEGORIES_SECURITE.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="min-w-40 flex-1 space-y-1">
        <span className="block text-xs font-medium">Localisation</span>
        <input className={cn(champ, "w-full")} list={listePieces} value={piece} onChange={(e) => setPiece(e.target.value)} maxLength={100} placeholder="ex. Chambre 2, Entrée" autoFocus />
      </label>
      <Button type="submit" size="sm">Ajouter</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOuvert(false)}>Annuler</Button>
      {erreur && <p role="alert" className="w-full text-xs text-destructive">{erreur}</p>}
    </form>
  );
}

function Point({
  point: p,
  listePieces,
  ajoute,
  modifier,
  ajouterAuTableau,
  supprimer,
}: {
  point: PointSecuriteVue;
  listePieces: string;
  ajoute: boolean;
  modifier: (m: Modif) => void;
  ajouterAuTableau: () => void;
  supprimer: () => void;
}) {
  const [commentaire, setCommentaire] = useState(p.commentaire);
  const [piece, setPiece] = useState(p.piece);
  const basculer = (a: string) =>
    modifier({ alterations: p.alterations.includes(a) ? p.alterations.filter((x) => x !== a) : [...p.alterations, a] });

  return (
    <li data-testid="point-securite" className="space-y-2 rounded-lg border border-orange-200 bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        {p.manuel ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Catégorie" className={cn(champ, "font-semibold")} value={p.categorie ?? ""}
              onChange={(e) => modifier({ categorie: e.target.value })}
            >
              {CATEGORIES_SECURITE.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input
              aria-label={`Localisation : ${p.element}`} className={cn(champ, "w-44")} list={listePieces} value={piece} maxLength={100}
              onChange={(e) => setPiece(e.target.value)}
              onBlur={() => { if (piece.trim() && piece.trim() !== p.piece) modifier({ piece: piece.trim() }); else setPiece(p.piece); }}
            />
          </div>
        ) : (
          <p className="min-w-0">
            <span className="font-semibold">{p.piece}</span> · {p.element}
            {p.constat && <span className="text-muted-foreground"> — {p.constat}</span>}
          </p>
        )}
        <div className="flex items-center gap-1.5">
          {ajoute ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-medium text-orange-900">
              <Check className="size-3.5" aria-hidden /> Ajouté au tableau
            </span>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={ajouterAuTableau} aria-label={`Ajouter au tableau : ${p.piece}, ${p.element}`}>
              <Plus aria-hidden /> Ajouter au tableau
            </Button>
          )}
          {p.manuel && (
            <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={supprimer} aria-label={`Supprimer le point : ${p.piece}, ${p.element}`}>
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      </div>
      <div role="group" aria-label={`Constats : ${p.element}`} className="flex flex-wrap gap-1.5">
        {ALTERATIONS_SECURITE.map((a) => {
          const coche = p.alterations.includes(a);
          return (
            <button
              key={a} type="button" aria-pressed={coche} onClick={() => basculer(a)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
                coche ? "border-orange-400 bg-orange-100 font-medium text-orange-950" : "border-input bg-card text-muted-foreground hover:bg-muted",
              )}
            >
              {coche && <Check className="size-3" aria-hidden />} {a}
            </button>
          );
        })}
      </div>
      <label className="block">
        <span className="sr-only">Commentaire : {p.element}</span>
        <textarea
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          onBlur={() => { if (commentaire.trim() !== p.commentaire) modifier({ commentaire: commentaire.trim() }); }}
          maxLength={500}
          rows={1}
          placeholder="Commentaire (ex. 2 détecteurs : un absent dans la chambre, un sans pile dans l'entrée)"
          className="field-sizing-content min-h-8 w-full resize-none rounded-md border border-input bg-card px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
      </label>
    </li>
  );
}
