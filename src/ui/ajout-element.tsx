"use client";

import { Plus } from "lucide-react";
import { FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * « + Ajouter un élément » dans le cadre du ménage ou du détartrage : une petite fenêtre demande la pièce (proposée parmi
 * celles déjà présentes, ou nouvelle), l'élément et la quantité (minutes ou nombre). Ne crée pas de nouvelle ligne.
 */
export function AjoutElement({
  titre,
  pieces,
  libelleQuantite,
  quantiteParDefaut,
  maximum,
  ajouter,
}: {
  titre: string;
  pieces: string[];
  libelleQuantite: string;
  quantiteParDefaut: number;
  maximum: number;
  ajouter: (e: { piece: string; texte: string; quantite: number }) => void;
}) {
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const [piece, setPiece] = useState(pieces[0] ?? "");
  const [texte, setTexte] = useState("");
  const [quantite, setQuantite] = useState(String(quantiteParDefaut));
  const [erreur, setErreur] = useState<string | null>(null);

  const ouvrir = (o: boolean) => {
    setOuvert(o);
    if (o) { setTexte(""); setQuantite(String(quantiteParDefaut)); setErreur(null); }
  };

  const valider = (e: FormEvent) => {
    e.preventDefault();
    const q = Number(quantite.replace(",", "."));
    if (!piece.trim()) return setErreur("Indiquez la pièce.");
    if (!texte.trim()) return setErreur("Décrivez l'élément.");
    if (!Number.isInteger(q) || q < 1 || q > maximum) return setErreur(`${libelleQuantite} : un nombre entier entre 1 et ${maximum}.`);
    ajouter({ piece: piece.trim(), texte: texte.trim(), quantite: q });
    setOuvert(false);
  };

  return (
    <Dialog open={ouvert} onOpenChange={ouvrir}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded px-0.5 text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Plus className="size-3.5 shrink-0" aria-hidden /> Ajouter un élément
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>L&apos;élément s&apos;ajoute dans la même ligne ; le total est recalculé.</DialogDescription>
        </DialogHeader>
        <form onSubmit={valider} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor={`${id}-piece`} className="text-sm font-medium">Pièce</label>
            <Input id={`${id}-piece`} list={`${id}-pieces`} value={piece} onChange={(e) => setPiece(e.target.value)} maxLength={100} />
            <datalist id={`${id}-pieces`}>{pieces.map((p) => <option key={p} value={p} />)}</datalist>
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-texte`} className="text-sm font-medium">Élément</label>
            <Input id={`${id}-texte`} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={200} placeholder="ex. crochets adhésifs" autoFocus />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-quantite`} className="text-sm font-medium">{libelleQuantite}</label>
            <Input id={`${id}-quantite`} className="w-28" inputMode="numeric" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
          </div>
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOuvert(false)}>Annuler</Button>
            <Button type="submit">Ajouter</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
