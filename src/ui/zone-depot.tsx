"use client";

import { FileText, UploadCloud, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formaterTaille, MAX_FICHIERS_ZONE, refusFichier } from "./fichiers-client";

type Props = {
  titre: string;
  fichiers: File[];
  onChange: (fichiers: File[]) => void;
  /** Message d'erreur du serveur à afficher sous la zone. */
  erreurExterne?: string;
  desactive?: boolean;
};

/** Zone de dépôt : glisser-déposer ou clic, plusieurs fichiers, liste avec retrait. */
export function ZoneDepot({ titre, fichiers, onChange, erreurExterne, desactive }: Props) {
  const id = useId();
  const entree = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const [erreur, setErreur] = useState("");

  function ajouter(liste: FileList | File[] | null) {
    if (!liste || desactive) return;
    const recus = Array.from(liste);
    const valides = recus.filter((f) => refusFichier(f) === null);
    let message = recus.map(refusFichier).find((m) => m !== null) ?? "";
    let suite = [...fichiers, ...valides];
    if (suite.length > MAX_FICHIERS_ZONE) {
      suite = suite.slice(0, MAX_FICHIERS_ZONE);
      message = `${MAX_FICHIERS_ZONE} fichiers maximum par zone`;
    }
    setErreur(message);
    if (suite.length !== fichiers.length) onChange(suite);
    if (entree.current) entree.current.value = ""; // permet de redéposer le même fichier
  }

  const message = erreur || erreurExterne;
  return (
    <section className="space-y-3 rounded-xl border bg-secondary p-5">
      <h2 className="text-base font-semibold">{titre}</h2>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!desactive) setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSurvol(false);
          ajouter(e.dataTransfer.files);
        }}
        className={cn(
          "relative flex flex-col items-center gap-2 rounded-xl border-2 border-dashed bg-card px-6 py-8 text-center transition-colors",
          "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30",
          survol ? "border-primary bg-accent" : "border-input hover:border-primary/60 hover:bg-accent/40",
          desactive && "pointer-events-none opacity-60",
          message && "border-destructive/60",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <UploadCloud className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-medium">
          Glissez vos fichiers ici ou <span className="text-primary underline underline-offset-4">parcourez</span>
        </p>
        <p className="text-xs text-muted-foreground">PDF, JPEG ou PNG, 50 Mo maximum par fichier</p>
        <input
          ref={entree}
          id={id}
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
          aria-label={titre}
          aria-describedby={message ? `${id}-erreur` : undefined}
          disabled={desactive}
          onChange={(e) => ajouter(e.target.files)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
      {message && (
        <p id={`${id}-erreur`} role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      {fichiers.length > 0 && (
        <ul className="divide-y rounded-xl border bg-card">
          {fichiers.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formaterTaille(f.size)}</span>
              <button
                type="button"
                aria-label={`Retirer ${f.name}`}
                disabled={desactive}
                onClick={() => {
                  setErreur("");
                  onChange(fichiers.filter((_, j) => j !== i));
                }}
                className="rounded-md p-1 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
