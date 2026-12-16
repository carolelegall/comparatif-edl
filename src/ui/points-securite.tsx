"use client";

import { Check, Plus, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ALTERATIONS_SECURITE } from "@/src/dossiers/points-securite";
import type { LigneVue, PointSecuriteVue } from "@/src/dossiers/vue";
import { appelerApi } from "./api-dossier";
import type { Executer } from "./photos-ligne";

/**
 * Encadré orangé « Points de sécurité constatés » : chaque point repéré par l'IA (détecteur de fumée, prise
 * arrachée…) reste affiché. L'agence coche un ou plusieurs constats, ajoute un commentaire, et peut l'ajouter au
 * tableau des imputations quand le locataire est en cause.
 */
export function PointsSecurite({
  dossierId,
  initial,
  lignesIds,
  executer,
  onLigneAjoutee,
}: {
  dossierId: string;
  initial: PointSecuriteVue[];
  lignesIds: Set<string>;
  executer: Executer;
  onLigneAjoutee: (l: LigneVue) => void;
}) {
  const [points, setPoints] = useState(initial);
  if (points.length === 0) return null;

  const remplacer = (p: PointSecuriteVue) => setPoints((ps) => ps.map((x) => (x.index === p.index ? p : x)));
  const enregistrer = async (p: PointSecuriteVue, m: { commentaire?: string; alterations?: string[] }) => {
    remplacer({ ...p, ...m });
    const r = await executer(() => appelerApi<{ point: PointSecuriteVue }>(`/api/dossiers/${dossierId}/securite`, { method: "PATCH", json: { index: p.index, ...m } }));
    remplacer(r.ok ? r.valeur.point : p);
  };
  const ajouter = async (p: PointSecuriteVue) => {
    const r = await executer(() =>
      appelerApi<{ point: PointSecuriteVue; ligne: LigneVue }>(`/api/dossiers/${dossierId}/securite`, { method: "POST", json: { index: p.index } }),
    );
    if (!r.ok) return;
    remplacer(r.valeur.point);
    onLigneAjoutee(r.valeur.ligne);
  };

  return (
    <section aria-labelledby="titre-securite" data-testid="points-securite" className="space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-5 text-sm">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-orange-600" aria-hidden />
        <div>
          <h2 id="titre-securite" className="font-semibold text-orange-950">Points de sécurité constatés</h2>
          <p className="text-orange-900/80">
            À signaler au propriétaire. Ajoutez un point au tableau seulement si le locataire est en cause.
          </p>
        </div>
      </div>
      <ul className="space-y-2">
        {points.map((p) => (
          <Point key={p.index} point={p} ajoute={!!p.ligneId && lignesIds.has(p.ligneId)} enregistrer={(m) => enregistrer(p, m)} ajouter={() => ajouter(p)} />
        ))}
      </ul>
    </section>
  );
}

function Point({
  point: p,
  ajoute,
  enregistrer,
  ajouter,
}: {
  point: PointSecuriteVue;
  ajoute: boolean;
  enregistrer: (m: { commentaire?: string; alterations?: string[] }) => void;
  ajouter: () => void;
}) {
  const [commentaire, setCommentaire] = useState(p.commentaire);
  const basculer = (a: string) =>
    enregistrer({ alterations: p.alterations.includes(a) ? p.alterations.filter((x) => x !== a) : [...p.alterations, a] });

  return (
    <li data-testid="point-securite" className="space-y-2 rounded-lg border border-orange-200/70 bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0">
          <span className="font-semibold">{p.piece}</span> · {p.element}
          {p.constat && <span className="text-muted-foreground"> — {p.constat}</span>}
        </p>
        {ajoute ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-medium text-orange-900">
            <Check className="size-3.5" aria-hidden /> Ajouté au tableau
          </span>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={ajouter} aria-label={`Ajouter au tableau : ${p.piece}, ${p.element}`}>
            <Plus aria-hidden /> Ajouter au tableau
          </Button>
        )}
      </div>
      <div role="group" aria-label={`Constats : ${p.element}`} className="flex flex-wrap gap-1.5">
        {ALTERATIONS_SECURITE.map((a) => {
          const coche = p.alterations.includes(a);
          return (
            <button
              key={a}
              type="button"
              aria-pressed={coche}
              onClick={() => basculer(a)}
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
          onBlur={() => { if (commentaire.trim() !== p.commentaire) enregistrer({ commentaire: commentaire.trim() }); }}
          maxLength={500}
          rows={1}
          placeholder="Commentaire (ex. 2 détecteurs : un absent dans la chambre, un sans pile dans l'entrée)"
          className="field-sizing-content min-h-8 w-full resize-none rounded-md border border-input bg-card px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
      </label>
    </li>
  );
}
