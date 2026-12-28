"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ResultatSaisie<T> = { ok: true; valeur: T } | { ok: false; message: string };

type Props<T> = {
  /** Nom du champ : étiquette accessible du bouton et du champ de saisie (« Prix unitaire TTC »). */
  etiquette: string;
  /** Contenu affiché au repos. */
  affichage: ReactNode;
  /** Valeur actuelle en texte brut (lecteurs d'écran). */
  texteAccessible: string;
  /** Texte proposé à la modification. */
  saisieInitiale: string;
  valider: (saisie: string) => ResultatSaisie<T>;
  /** Appelé avec la valeur validée, seulement si elle diffère de la valeur actuelle. */
  onSave: (valeur: T) => void;
  type?: "texte" | "date" | "liste";
  options?: { valeur: string; libelle: string }[];
  className?: string;
  align?: "gauche" | "droite";
};

/**
 * Cellule modifiable au clavier et à la souris : clic, Entrée ou F2 pour modifier ; Entrée valide, Échap annule,
 * Tab valide et passe à la cellule suivante. Saisie invalide : bordure rouge et message, valeur inchangée, rien n'est envoyé.
 */
export function CelluleEditable<T>({
  etiquette, affichage, texteAccessible, saisieInitiale, valider, onSave, type = "texte", options, className, align = "gauche",
}: Props<T>) {
  const [edition, setEdition] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const idErreur = useId();
  const bouton = useRef<HTMLButtonElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  // Date saisie à moitié : le champ lit alors « vide » sans l'être (aucun évènement de saisie n'est émis).
  const incomplet = () => champ.current?.validity.badInput === true;
  const ferme = useRef(false); // fermeture déjà décidée : le blur qui suit ne doit rien refaire
  const rendreLeFocus = useRef(false);

  useEffect(() => {
    if (!edition && rendreLeFocus.current) {
      rendreLeFocus.current = false;
      bouton.current?.focus();
    }
  }, [edition]);

  function ouvrir() {
    ferme.current = false;
    setSaisie(saisieInitiale);
    setErreur(null);
    setEdition(true);
  }

  function fermer(avecFocus: boolean) {
    ferme.current = true;
    rendreLeFocus.current = avecFocus;
    setErreur(null);
    setEdition(false);
  }

  /** Valide la saisie ; renvoie false (et affiche le message) si elle est invalide. */
  function confirmer(texte: string, avecFocus: boolean): boolean {
    if (incomplet()) {
      setErreur("Date incomplète ou invalide : saisissez jour, mois et année.");
      return false;
    }
    if (texte.trim() === saisieInitiale.trim()) {
      fermer(avecFocus);
      return true;
    }
    const r = valider(texte);
    if (!r.ok) {
      setErreur(r.message);
      return false;
    }
    const initiale = valider(saisieInitiale);
    if (initiale.ok && Object.is(initiale.valeur, r.valeur)) {
      fermer(avecFocus); // « 40,0 » sur « 40 » : même valeur, rien à envoyer
      return true;
    }
    fermer(avecFocus);
    onSave(r.valeur);
    return true;
  }

  const classesChamp = cn(
    "h-8 w-full min-w-0 rounded-md border bg-background px-1.5 text-[13px] shadow-xs outline-none focus-visible:ring-[3px]",
    align === "droite" && "text-right",
    erreur ? "border-destructive focus-visible:ring-destructive/25" : "border-primary focus-visible:ring-ring/30",
  );

  function surTouche(e: React.KeyboardEvent, texte: string) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // ne referme pas un dialogue parent
      fermer(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      confirmer(texte, true);
    } else if (e.key === "Tab" && (incomplet() || texte.trim() !== saisieInitiale.trim())) {
      const r = incomplet() ? { ok: false as const, message: "Date incomplète ou invalide : saisissez jour, mois et année." } : valider(texte);
      if (!r.ok) {
        e.preventDefault(); // on ne quitte pas une saisie invalide : le message reste affiché
        setErreur(r.message);
      }
    }
  }

  function surBlur(texte: string) {
    if (ferme.current) return;
    // Focus perdu : une saisie valide est enregistrée, une saisie invalide est abandonnée (valeur inchangée).
    if (!confirmer(texte, false)) fermer(false);
  }

  if (!edition) {
    return (
      <button
        ref={bouton}
        type="button"
        aria-label={`${etiquette} : ${texteAccessible}`}
        title="Cliquer pour modifier"
        onClick={ouvrir}
        onKeyDown={(e) => e.key === "F2" && (e.preventDefault(), ouvrir())}
        className={cn(
          "w-full min-w-0 rounded-md px-1.5 py-1 text-[13px] outline-none transition-colors hover:bg-accent/70 focus-visible:ring-[3px] focus-visible:ring-ring/40",
          align === "droite" ? "text-right" : "text-left",
          className,
        )}
      >
        {affichage}
      </button>
    );
  }

  return (
    <div className="relative">
      {type === "liste" ? (
        <select
          autoFocus
          aria-label={etiquette}
          aria-invalid={erreur ? true : undefined}
          value={saisie}
          className={classesChamp}
          onChange={(e) => confirmer(e.target.value, true)}
          onKeyDown={(e) => e.key === "Escape" && surTouche(e, saisie)}
          onBlur={() => surBlur(saisie)}
        >
          {options?.map((o) => (
            <option key={o.valeur} value={o.valeur}>{o.libelle}</option>
          ))}
        </select>
      ) : (
        <input
          ref={champ}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          type={type === "date" ? "date" : "text"}
          aria-label={etiquette}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={erreur ? idErreur : undefined}
          value={saisie}
          className={classesChamp}
          onChange={(e) => {
            setSaisie(e.target.value);
            setErreur(null);
          }}
          onKeyDown={(e) => surTouche(e, saisie)}
          onBlur={() => surBlur(saisie)}
        />
      )}
      {erreur && (
        <span
          role="alert"
          id={idErreur}
          className="absolute left-0 top-full z-30 mt-1 w-max max-w-64 rounded-md bg-destructive px-2 py-1 text-xs font-medium text-white shadow-md"
        >
          {erreur}
        </span>
      )}
    </div>
  );
}
