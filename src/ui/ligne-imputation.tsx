"use client";

import { AlertTriangle, FileText, GripVertical, MoreHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { montantsLigne } from "@/src/domain/recap";
import { complementPct, formaterEuros, parserMontantCentimes, parserNombre, parserPourcentage } from "@/src/domain/nombres";
import { ETATS, LIBELLES_ETAT, type LigneVue } from "@/src/dossiers/vue";
import { CelluleEditable, type ResultatSaisie } from "./cellule-editable";
import { DetailDetartrageLigne } from "./detail-detartrage";
import { DetailMenageLigne } from "./detail-menage";
import { centimesVersSaisie, centimesVersTexte, formaterPct, nombreVersSaisie, raisonsAVerifier } from "./formats";
import { PhotosLigne, type Executer } from "./photos-ligne";
import type { PhotoVue } from "@/src/dossiers/vue";

export type ActionsLigne = {
  /** Envoie la modification (corps de l'API) ; `local` est appliqué tout de suite à l'écran. */
  modifier: (id: string, corps: Record<string, unknown>, local: Partial<LigneVue>) => void;
  supprimer: (id: string) => void;
  joindreDevis: (id: string, fichier: File) => void;
  onLigne: (l: LigneVue) => void;
  executer: Executer;
  /** Déplacer d'un rang dans sa pièce, ou vers une autre pièce. */
  deplacer: (id: string, cible: { sens: "haut" | "bas" } | { piece: string } | { versLigne: string }) => void;
  /** Pièces du dossier, pour « Déplacer vers une autre pièce ». */
  pieces: string[];
};

const TYPE_GLISSER = "application/x-chiffredl-ligne";

/** Lignes regroupées en bloc (ménage, détartrage, déplacement) : elles ne changent pas de pièce. */
const BLOCS = new Set(["Ménage", "Détartrage", "Prise en charge et déplacement", "Ensemble du logement"]);

const texte = (max: number, nom: string) => (s: string): ResultatSaisie<string> => {
  const v = s.trim();
  return v === "" ? { ok: false, message: `${nom} : champ obligatoire.` } : v.length > max ? { ok: false, message: `${nom} : ${max} caractères maximum.` } : { ok: true, valeur: v };
};
const montant = (s: string): ResultatSaisie<number> => {
  const c = parserMontantCentimes(s);
  return c === null || c > 100_000_000 ? { ok: false, message: "Montant invalide : saisissez un nombre, par exemple 12,50." } : { ok: true, valeur: c };
};
const quantite = (s: string): ResultatSaisie<number> => {
  const n = parserNombre(s);
  return n === null || n <= 0 || n > 1_000_000 ? { ok: false, message: "Quantité invalide : saisissez un nombre supérieur à 0." } : { ok: true, valeur: n };
};
const pourcentage = (s: string): ResultatSaisie<number> => {
  const n = parserPourcentage(s);
  return n === null ? { ok: false, message: "Pourcentage invalide : saisissez un nombre entre 0 et 100 (deux décimales au plus), par exemple 42,86." } : { ok: true, valeur: n };
};

const PASTILLES = {
  BIBLIOTHEQUE: { libelle: "Bibliothèque", classe: "bg-secondary text-secondary-foreground" },
  ESTIME_IA: { libelle: "Estimé IA", classe: "bg-amber-100 text-amber-800" },
  MODIFIE: { libelle: "Modifié", classe: "bg-accent text-accent-foreground" },
  SUR_DEVIS: { libelle: "Sur devis", classe: "border-primary/30 bg-background text-primary" },
} as const;

const optionsEtat = ETATS.map((e) => ({ valeur: e, libelle: `${e} — ${LIBELLES_ETAT[e]}` }));

export function LigneImputation({ ligne: l, photosDossier, actions }: { ligne: LigneVue; photosDossier: PhotoVue[]; actions: ActionsLigne }) {
  const fichierDevis = useRef<HTMLInputElement>(null);
  const [deplacement, setDeplacement] = useState(false);
  const [survol, setSurvol] = useState(false);
  const { brut, net } = montantsLigne(l);
  const pastille = PASTILLES[l.surDevis ? "SUR_DEVIS" : l.origine === "SUR_DEVIS" ? "MODIFIE" : l.origine];
  const raisons = l.aVerifier ? raisonsAVerifier(l) : [];
  const modifier = (corps: Record<string, unknown>, local: Partial<LigneVue>) => actions.modifier(l.id, corps, local);
  const abattement = l.pctLocataire === null ? null : complementPct(l.pctLocataire);
  const enregistrerPart = (part: number) => modifier({ pct: part }, { pctLocataire: part, pctModifie: true });

  const cellEtat = (role: "Entrée" | "Sortie") => {
    const cle = role === "Entrée" ? "etatEntree" : "etatSortie";
    const obs = role === "Entrée" ? l.obsEntree : l.obsSortie;
    return (
      <>
        <CelluleEditable
          etiquette={`État ${role === "Entrée" ? "à l'entrée" : "à la sortie"}`}
          type="liste"
          options={optionsEtat}
          affichage={<span className="font-semibold">{l[cle]}</span>}
          texteAccessible={LIBELLES_ETAT[l[cle]]}
          saisieInitiale={l[cle]}
          valider={(s) => ({ ok: true, valeur: s })}
          onSave={(v) => modifier({ [cle]: v }, { [cle]: v } as Partial<LigneVue>)}
        />
        {obs && <p className="line-clamp-2 px-1.5 text-[11px] leading-snug text-muted-foreground" title={obs}>{obs}</p>}
        <div className="mt-1 px-1.5">
          <PhotosLigne
            ligne={l} photosDossier={photosDossier} onLigne={actions.onLigne} executer={actions.executer}
            role={role === "Entrée" ? "ENTREE" : "SORTIE"} ajout={role === "Sortie"}
          />
        </div>
      </>
    );
  };

  return (
    <tr
      data-testid="ligne"
      className={cn(
        "border-b align-top transition-colors last:border-0", l.aVerifier ? "bg-amber-50 hover:bg-amber-50/80" : "bg-card hover:bg-muted/40",
        survol && "shadow-[inset_0_2px_0_var(--primary)]",
      )}
      // Glisser-déposer : on lâche une ligne sur une autre pour la mettre à sa place (les blocs de fin ne bougent pas).
      onDragOver={(e) => { if (!BLOCS.has(l.piece) && e.dataTransfer.types.includes(TYPE_GLISSER)) { e.preventDefault(); setSurvol(true); } }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        setSurvol(false);
        const id = e.dataTransfer.getData(TYPE_GLISSER);
        if (id && id !== l.id && !BLOCS.has(l.piece)) { e.preventDefault(); actions.deplacer(id, { versLigne: l.id }); }
      }}
    >
      <td className={cn("py-2 pl-3 pr-1", l.aVerifier && "shadow-[inset_3px_0_0_var(--color-amber-400)]")}>
        <div className="flex items-start gap-1">
          {!BLOCS.has(l.piece) && (
            <span
              draggable
              onDragStart={(e) => { e.dataTransfer.setData(TYPE_GLISSER, l.id); e.dataTransfer.effectAllowed = "move"; }}
              title="Glisser pour déplacer la ligne" aria-label={`Glisser pour déplacer : ${l.element}`}
              className="mt-1 shrink-0 cursor-grab text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
            >
              <GripVertical className="size-4" aria-hidden />
            </span>
          )}
          {l.aVerifier && (
            <span
              role="note"
              data-testid="a-verifier"
              tabIndex={0}
              aria-label={`À vérifier : ${raisons.join(" ")}`}
              title={raisons.join("\n")}
              className="mt-1 shrink-0 cursor-help rounded text-amber-600 outline-none focus-visible:ring-[3px] focus-visible:ring-amber-400/50"
            >
              <AlertTriangle className="size-4" aria-hidden />
            </span>
          )}
          <CelluleEditable
            etiquette="Élément" affichage={<span className="font-medium">{l.element}</span>} texteAccessible={l.element}
            saisieInitiale={l.element} valider={texte(200, "Élément")} onSave={(v) => modifier({ element: v }, { element: v })}
          />
        </div>
      </td>
      <td className="px-0.5 py-2">{cellEtat("Entrée")}</td>
      <td className="px-0.5 py-2">{cellEtat("Sortie")}</td>
      <td className="px-0.5 py-2">
        {l.detailMenage ? (
          <DetailMenageLigne ligne={l} detail={l.detailMenage} modifier={modifier} />
        ) : l.detailDetartrage ? (
          <DetailDetartrageLigne detail={l.detailDetartrage} modifier={modifier} />
        ) : (
          <CelluleEditable
            etiquette="Travaux" affichage={l.travaux} texteAccessible={l.travaux}
            saisieInitiale={l.travaux} valider={texte(500, "Travaux")} onSave={(v) => modifier({ travaux: v }, { travaux: v })}
          />
        )}
      </td>
      <td className="px-0.5 py-2">
        <CelluleEditable
          etiquette="Domaine" className="text-xs text-muted-foreground" affichage={l.domaine} texteAccessible={l.domaine}
          saisieInitiale={l.domaine} valider={texte(200, "Domaine")} onSave={(v) => modifier({ domaine: v }, { domaine: v })}
        />
      </td>
      <td className="px-0.5 py-2">
        <CelluleEditable
          etiquette="Quantité" align="droite" affichage={<span className="tabular-nums">{l.quantite.toLocaleString("fr-FR")}</span>}
          texteAccessible={String(l.quantite)} saisieInitiale={nombreVersSaisie(l.quantite)} valider={quantite}
          onSave={(v) => modifier({ quantite: v }, { quantite: v, ...(l.surDevis ? {} : { origine: "MODIFIE" as const }) })}
        />
      </td>
      <td className="px-0.5 py-2">
        <CelluleEditable
          etiquette="Unité" affichage={l.unite} texteAccessible={l.unite}
          saisieInitiale={l.unite} valider={texte(20, "Unité")} onSave={(v) => modifier({ unite: v }, { unite: v })}
        />
      </td>
      <td className="px-0.5 py-2">
        {l.surDevis ? (
          <CelluleEditable
            etiquette="Montant du devis TTC" align="droite"
            affichage={
              l.montantDevisCentimes === null ? (
                <span className="text-xs text-muted-foreground">—</span>
              ) : (
                <span className="tabular-nums">{formaterEuros(l.montantDevisCentimes)}</span>
              )
            }
            texteAccessible={l.montantDevisCentimes === null ? "sur devis, montant non saisi" : formaterEuros(l.montantDevisCentimes)}
            saisieInitiale={l.montantDevisCentimes === null ? "" : centimesVersSaisie(l.montantDevisCentimes)}
            valider={montant}
            onSave={(c) => modifier({ montantDevis: centimesVersTexte(c) }, { montantDevisCentimes: c })}
          />
        ) : (
          <CelluleEditable
            etiquette="Prix unitaire TTC" align="droite"
            affichage={<span className="tabular-nums">{l.prixUnitaireCentimes === null ? "—" : formaterEuros(l.prixUnitaireCentimes)}</span>}
            texteAccessible={l.prixUnitaireCentimes === null ? "non renseigné" : formaterEuros(l.prixUnitaireCentimes)}
            saisieInitiale={l.prixUnitaireCentimes === null ? "" : centimesVersSaisie(l.prixUnitaireCentimes)}
            valider={montant}
            onSave={(c) => modifier({ prix: centimesVersTexte(c) }, { prixUnitaireCentimes: c, origine: "MODIFIE" })}
          />
        )}
        {/* Prix de la bibliothèque : cas normal, sans pastille (demande de l'administratrice). */}
        {(l.surDevis || l.origine !== "BIBLIOTHEQUE") && (
          <div className="mt-0.5 flex justify-end px-1.5">
            <Badge className={cn("px-2 py-0 text-[11px]", pastille.classe)}>{pastille.libelle}</Badge>
          </div>
        )}
      </td>
      <td className="px-0.5 py-2">
        <CelluleEditable
          etiquette="Vétusté" align="droite"
          affichage={abattement === null ? <span className="text-xs font-medium text-amber-700">à compléter</span> : <span className="tabular-nums">{formaterPct(abattement)}</span>}
          texteAccessible={abattement === null ? "à compléter" : formaterPct(abattement)}
          saisieInitiale={abattement === null ? "" : nombreVersSaisie(abattement)}
          valider={pourcentage}
          onSave={(v) => enregistrerPart(complementPct(v))}
        />
      </td>
      <td className="px-0.5 py-2">
        <CelluleEditable
          etiquette="Part locataire" align="droite"
          affichage={l.pctLocataire === null ? <span className="text-xs font-medium text-amber-700">à compléter</span> : <span className="font-medium tabular-nums">{formaterPct(l.pctLocataire)}</span>}
          texteAccessible={l.pctLocataire === null ? "à compléter" : formaterPct(l.pctLocataire)}
          saisieInitiale={l.pctLocataire === null ? "" : nombreVersSaisie(l.pctLocataire)}
          valider={pourcentage}
          onSave={enregistrerPart}
        />
      </td>
      <td className="px-0.5 py-2 text-right">
        {brut === null ? (
          <p className={cn("px-1.5 py-1 text-xs font-medium", l.surDevis ? "text-muted-foreground" : "text-amber-700")}>{l.surDevis ? "sur devis" : "montant manquant"}</p>
        ) : (
          <p className="px-1.5 py-1 font-semibold tabular-nums">{net === null ? "—" : formaterEuros(net)}</p>
        )}
        {brut !== null && net !== null && net !== brut && <p className="px-1.5 text-[11px] tabular-nums text-muted-foreground">{formaterEuros(brut)} brut</p>}
        {brut !== null && net === null && <p className="px-1.5 text-[11px] text-muted-foreground">{formaterEuros(brut)} brut</p>}
        {l.surDevis && l.devisDocumentId && (
          <a
            href={`/api/fichiers/${l.devisDocumentId}`} target="_blank" rel="noreferrer"
            className="mt-0.5 inline-flex max-w-full items-center gap-1 px-1.5 text-[11px] text-primary hover:underline"
          >
            <FileText className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{l.devisNom ?? "Devis"}</span>
          </a>
        )}
      </td>
      {/* Toujours visible, même quand le tableau défile en largeur. */}
      <td className="sticky right-0 bg-inherit py-2 pl-1 pr-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Actions de la ligne">
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {l.surDevis ? (
              <>
                <DropdownMenuItem onSelect={() => fichierDevis.current?.click()}>Joindre le devis</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => modifier({ surDevis: false }, { surDevis: false })}>Revenir au prix</DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem onSelect={() => modifier({ surDevis: true }, { surDevis: true, origine: "SUR_DEVIS" })}>Passer sur devis</DropdownMenuItem>
            )}
            {l.aVerifier ? (
              <DropdownMenuItem onSelect={() => modifier({ aVerifier: false }, { aVerifier: false })}>Marquer comme vérifié</DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => modifier({ aVerifier: true }, { aVerifier: true })}>Marquer comme non vérifié</DropdownMenuItem>
            )}
            {!BLOCS.has(l.piece) && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => actions.deplacer(l.id, { sens: "haut" })}>Monter</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.deplacer(l.id, { sens: "bas" })}>Descendre</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setDeplacement(true)}>Déplacer vers une autre pièce…</DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onSelect={() => actions.supprimer(l.id)}>Supprimer</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {deplacement && (
          <DialogueDeplacement
            element={l.element} actuelle={l.piece} pieces={actions.pieces.filter((p) => p !== l.piece && !BLOCS.has(p))}
            onClose={() => setDeplacement(false)} deplacer={(piece) => actions.deplacer(l.id, { piece })}
          />
        )}
        {l.surDevis && (
          <input
            ref={fichierDevis} type="file" accept="application/pdf" className="hidden" aria-label="Fichier du devis"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) actions.joindreDevis(l.id, f);
            }}
          />
        )}
      </td>
    </tr>
  );
}

const AUTRE = "__autre__";

function DialogueDeplacement({ element, actuelle, pieces, onClose, deplacer }: {
  element: string; actuelle: string; pieces: string[]; onClose: () => void; deplacer: (piece: string) => void;
}) {
  const [choix, setChoix] = useState(pieces[0] ?? AUTRE);
  const [autre, setAutre] = useState("");
  const piece = choix === AUTRE ? autre.trim() : choix;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!piece) return; deplacer(piece); onClose(); }}>
          <DialogHeader>
            <DialogTitle>Déplacer « {element} »</DialogTitle>
            <DialogDescription>Actuellement dans « {actuelle} ». La ligne se place à la fin de la pièce choisie.</DialogDescription>
          </DialogHeader>
          <label className="grid gap-1 text-sm font-medium">Vers la pièce
            <select aria-label="Vers la pièce" value={choix} onChange={(e) => setChoix(e.target.value)}
              className="h-9 rounded-md border border-input bg-card px-2 text-sm font-normal outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30">
              {pieces.map((p) => <option key={p}>{p}</option>)}
              <option value={AUTRE}>Autre pièce…</option>
            </select>
          </label>
          {choix === AUTRE && <Input autoFocus aria-label="Nom de la nouvelle pièce" placeholder="Ex. Chambre 2" maxLength={100} value={autre} onChange={(e) => setAutre(e.target.value)} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={!piece}>Déplacer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
