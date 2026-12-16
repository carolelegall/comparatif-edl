"use client";

import { ChevronDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { RubriqueAide } from "@/src/aide/questions";

const normaliser = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Centre d'aide : recherche dans toutes les questions et réponses, rubriques avec sommaire, réponses dépliables. */
export function CentreAide({ rubriques }: { rubriques: RubriqueAide[] }) {
  const [recherche, setRecherche] = useState("");
  const termes = normaliser(recherche).split(/\s+/).filter(Boolean);
  const filtrees = useMemo(
    () =>
      rubriques
        .map((r) => ({
          ...r,
          questions: r.questions.filter((q) => {
            const texte = normaliser(`${r.titre} ${q.q} ${q.r.join(" ")}`);
            return termes.every((t) => texte.includes(t));
          }),
        }))
        .filter((r) => r.questions.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `termes` dérive de `recherche`
    [rubriques, recherche],
  );
  const total = filtrees.reduce((n, r) => n + r.questions.length, 0);

  return (
    <div className="space-y-6">
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher : vétusté, ménage, PDF, mot de passe…"
          aria-label="Rechercher dans l'aide"
          className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
      </div>

      {!termes.length && (
        <nav aria-label="Rubriques" className="flex flex-wrap gap-2">
          {rubriques.map((r) => (
            <a key={r.id} href={`#${r.id}`} className="rounded-full border bg-card px-3 py-1 text-sm hover:border-primary/40 hover:text-primary">
              {r.titre}
            </a>
          ))}
        </nav>
      )}

      {termes.length > 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {total === 0 ? "Aucune réponse ne correspond à votre recherche." : `${total} réponse${total > 1 ? "s" : ""}`}
        </p>
      )}

      {filtrees.map((r) => (
        <section key={r.id} id={r.id} aria-labelledby={`titre-${r.id}`} className="scroll-mt-6 space-y-3 rounded-xl border bg-secondary p-5">
          <h2 id={`titre-${r.id}`} className="text-lg font-semibold">{r.titre}</h2>
          <div className="space-y-2">
            {r.questions.map((q) => (
              <details key={q.q} open={termes.length > 0} className="group rounded-lg border bg-card px-4 py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium marker:hidden">
                  {q.q}
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                  {q.r.map((p) => <p key={p}>{p}</p>)}
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
