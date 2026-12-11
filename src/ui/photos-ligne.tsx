"use client";

import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { LigneVue, PhotoVue } from "@/src/dossiers/vue";
import { appelerApi, envoiFichier } from "./api-dossier";
import { TAILLE_MAX_FICHIER } from "./fichiers-client";

export type Executer = <T>(
  action: () => Promise<T>,
  silencieux?: boolean,
) => Promise<{ ok: true; valeur: T } | { ok: false; message: string }>;

type Props = {
  ligne: LigneVue;
  /** Photos d'un seul constat (sous l'état d'entrée ou de sortie) ; la visionneuse montre toujours les deux. */
  role?: PhotoVue["role"];
  /** Affiche le bouton « Changer / ajouter une photo ». */
  ajout?: boolean;
  photosDossier: PhotoVue[];
  onLigne: (l: LigneVue) => void;
  executer: Executer;
};

const MSG_FORMAT_PHOTO = "Format non accepté : JPEG ou PNG, 50 Mo maximum";
const urlPhoto = (id: string) => `/api/fichiers/${id}`;
const urlMiniature = (id: string) => `/api/fichiers/${id}?taille=miniature`;
const libelleRole = (p: PhotoVue) => (p.role === "ENTREE" ? "à l'entrée" : "à la sortie");

/** Vignettes de la ligne (agrandissables) et bouton « Changer / ajouter une photo ». */
export function PhotosLigne({ ligne, photosDossier, onLigne, executer, role, ajout = true }: Props) {
  const [visionneuse, setVisionneuse] = useState(false);
  const [choix, setChoix] = useState(false);
  // La photo de la dégradation (sortie) d'abord ; la photo d'entrée sert de comparaison dans la visionneuse.
  const photos = [...ligne.photos].sort((a, b) => (a.role === b.role ? 0 : a.role === "SORTIE" ? -1 : 1));
  const affichees = role ? photos.filter((p) => p.role === role) : photos;
  if (affichees.length === 0 && !ajout) return null;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {affichees.slice(0, 2).map((p) => (
        <button
          key={p.id}
          type="button"
          aria-label={`Agrandir la photo ${libelleRole(p)}`}
          onClick={() => setVisionneuse(true)}
          className="h-14 w-[4.5rem] shrink-0 overflow-hidden rounded-md border bg-muted outline-none transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- images protégées par la session, servies par notre API */}
          <img src={urlMiniature(p.id)} alt={`Photo ${libelleRole(p)}`} loading="lazy" className="size-full object-cover" />
        </button>
      ))}
      {affichees.length > 2 && (
        <button type="button" onClick={() => setVisionneuse(true)} className="text-xs font-medium text-muted-foreground hover:text-foreground">
          +{affichees.length - 2}
        </button>
      )}
      {ajout && <button
        type="button"
        aria-label="Changer / ajouter une photo"
        title="Changer / ajouter une photo"
        onClick={() => setChoix(true)}
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40",
          ligne.photos.length === 0 && "border border-dashed",
        )}
      >
        <ImagePlus className="size-4" aria-hidden />
      </button>}

      {visionneuse && <Visionneuse ligne={ligne} photos={photos} onClose={() => setVisionneuse(false)} onLigne={onLigne} executer={executer} />}
      {choix && <DialogueChoixPhoto ligne={ligne} photosDossier={photosDossier} onClose={() => setChoix(false)} onLigne={onLigne} executer={executer} />}
    </div>
  );
}

function Visionneuse({ ligne, photos, onClose, onLigne, executer }: { ligne: LigneVue; photos: PhotoVue[]; onClose: () => void; onLigne: Props["onLigne"]; executer: Executer }) {
  const entree = photos.filter((p) => p.role === "ENTREE");
  const sortie = photos.filter((p) => p.role === "SORTIE");

  async function retirer(p: PhotoVue) {
    const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${ligne.id}/photos?photoId=${p.id}`, { method: "DELETE" }));
    if (r.ok) {
      onLigne(r.valeur.ligne);
      if (r.valeur.ligne.photos.length === 0) onClose();
    }
  }

  const groupe = (titre: string, liste: PhotoVue[]) => (
    <section className="min-w-0 space-y-3">
      <h3 className="text-sm font-medium text-muted-foreground">{titre}</h3>
      {liste.map((p) => (
        <figure key={p.id} className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- images protégées par la session */}
          <img src={urlPhoto(p.id)} alt={`Photo ${libelleRole(p)}`} className="max-h-[68vh] w-full rounded-lg bg-muted object-contain" />
          <Button variant="ghost" size="sm" onClick={() => retirer(p)} className="text-muted-foreground hover:text-destructive">
            <Trash2 aria-hidden /> Retirer cette photo
          </Button>
        </figure>
      ))}
    </section>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("max-h-[92vh] overflow-y-auto", entree.length ? "max-w-6xl" : "max-w-3xl")}>
        <DialogHeader>
          <DialogTitle>Photos de l&apos;élément</DialogTitle>
          <DialogDescription>{ligne.piece} — {ligne.element}</DialogDescription>
        </DialogHeader>
        <div className={cn("grid gap-6", entree.length > 0 && sortie.length > 0 && "md:grid-cols-2")}>
          {entree.length > 0 && groupe("À l'entrée", entree)}
          {sortie.length > 0 && groupe("À la sortie", sortie)}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DialogueChoixPhoto({ ligne, photosDossier, onClose, onLigne, executer }: { ligne: LigneVue; photosDossier: PhotoVue[]; onClose: () => void; onLigne: Props["onLigne"]; executer: Executer }) {
  const [onglet, setOnglet] = useState(photosDossier.length > 0 ? "choisir" : "importer");
  const [selection, setSelection] = useState(() => new Set(ligne.photos.map((p) => p.id)));
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [survol, setSurvol] = useState(false);

  async function importer(fichiers: File[]) {
    setErreur("");
    if (fichiers.length === 0) return;
    setEnvoi(true);
    let derniere: LigneVue | null = null;
    let echec = false;
    for (const f of fichiers) {
      if (f.size === 0 || !/\.(jpe?g|png)$/i.test(f.name) || f.size > TAILLE_MAX_FICHIER) {
        setErreur(f.size > TAILLE_MAX_FICHIER ? "Fichier trop volumineux (plus de 50 Mo)." : MSG_FORMAT_PHOTO);
        echec = true;
        break;
      }
      const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${ligne.id}/photos`, { method: "POST", formData: envoiFichier(f) }), true);
      if (!r.ok) {
        setErreur(r.message);
        echec = true;
        break;
      }
      derniere = r.valeur.ligne;
      onLigne(derniere);
    }
    setEnvoi(false);
    if (derniere && !echec) onClose(); // en cas d'erreur, le dialogue reste ouvert pour la lire
  }

  async function enregistrer() {
    setEnvoi(true);
    const r = await executer(() => appelerApi<{ ligne: LigneVue }>(`/api/lignes/${ligne.id}/photos`, { method: "PUT", json: { photoIds: [...selection] } }));
    setEnvoi(false);
    if (r.ok) {
      onLigne(r.valeur.ligne);
      onClose();
    }
  }

  const bascule = (id: string, coche: boolean) =>
    setSelection((s) => {
      const n = new Set(s);
      if (coche) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Changer / ajouter une photo</DialogTitle>
          <DialogDescription>{ligne.piece} — {ligne.element}. Plusieurs photos sont possibles.</DialogDescription>
        </DialogHeader>
        <Tabs value={onglet} onValueChange={(v) => { setOnglet(v); setErreur(""); }}>
          <TabsList>
            <TabsTrigger value="choisir">Choisir dans les EDL</TabsTrigger>
            <TabsTrigger value="importer">Importer</TabsTrigger>
          </TabsList>

          <TabsContent value="choisir" className="mt-4 space-y-4">
            {photosDossier.length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune photo n&apos;a été trouvée dans ce dossier.</p>
            ) : (
              <ul className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
                {photosDossier.map((p) => {
                  const coche = selection.has(p.id);
                  return (
                    <li key={p.id} className={cn("relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted", coche && "ring-2 ring-primary")}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- images protégées par la session */}
                      <img src={urlMiniature(p.id)} alt={`Photo ${libelleRole(p)}`} loading="lazy" className="size-full object-cover" />
                      <label className="absolute inset-0 cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label={`Photo ${libelleRole(p)}${p.importee ? " (importée)" : ""}`}
                          checked={coche}
                          onChange={(e) => bascule(p.id, e.target.checked)}
                          className="absolute left-2 top-2 size-5 cursor-pointer accent-[var(--primary)]"
                        />
                      </label>
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white">
                        {p.importee ? "Importée" : p.role === "ENTREE" ? "Entrée" : "Sortie"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>Annuler</Button>
              <Button onClick={enregistrer} disabled={envoi}>
                {envoi && <Loader2 className="animate-spin" aria-hidden />} Enregistrer
              </Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="importer" className="mt-4 space-y-3">
            <label
              onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
              onDragLeave={() => setSurvol(false)}
              onDrop={(e) => { e.preventDefault(); setSurvol(false); void importer([...e.dataTransfer.files]); }}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                survol ? "border-primary bg-accent" : "hover:border-primary/50 hover:bg-accent/40",
              )}
            >
              {envoi ? <Loader2 className="size-6 animate-spin text-primary" aria-hidden /> : <ImagePlus className="size-6 text-primary" aria-hidden />}
              <span className="text-sm font-medium">Glissez-déposez des photos ici ou cliquez pour les choisir</span>
              <span className="text-xs text-muted-foreground">JPEG ou PNG, 50 Mo maximum</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                aria-label="Choisir une photo"
                className="sr-only"
                disabled={envoi}
                onChange={(e) => {
                  const fichiers = [...(e.target.files ?? [])];
                  e.target.value = "";
                  void importer(fichiers);
                }}
              />
            </label>
            {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
