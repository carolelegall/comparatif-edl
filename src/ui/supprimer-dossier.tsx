"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Suppression d'un dossier. Par défaut, il va à la corbeille (récupérable 30 jours) : simple confirmation.
 * Effacement définitif (depuis la corbeille) : confirmation par la saisie de « SUPPRIMER ».
 */
export function DialogueSuppression({
  ouvert, fermer, supprimer, definitif = false,
}: { ouvert: boolean; fermer: () => void; supprimer: () => Promise<void>; definitif?: boolean }) {
  const [saisie, setSaisie] = useState("");
  const [envoi, setEnvoi] = useState(false);
  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o && !envoi) { setSaisie(""); fermer(); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{definitif ? "Effacer définitivement ce dossier ?" : "Supprimer ce dossier ?"}</DialogTitle>
          <DialogDescription>
            {definitif
              ? "Cette action est définitive : le dossier, ses documents, ses photos et ses devis seront effacés."
              : "Il est placé dans la corbeille : vous pouvez le restaurer pendant 30 jours. Ensuite, il est effacé définitivement."}
          </DialogDescription>
        </DialogHeader>
        {definitif && (
          <div className="space-y-2">
            <label htmlFor="confirmation-suppression" className="text-sm font-medium">Saisissez SUPPRIMER pour confirmer</label>
            <Input id="confirmation-suppression" autoComplete="off" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={fermer} disabled={envoi}>Annuler</Button>
          <Button
            variant="destructive"
            disabled={(definitif && saisie !== "SUPPRIMER") || envoi}
            onClick={async () => {
              setEnvoi(true);
              await supprimer();
              setEnvoi(false);
              setSaisie("");
            }}
          >
            {envoi && <Loader2 className="animate-spin" aria-hidden />} {definitif ? "Effacer définitivement" : "Mettre à la corbeille"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Bouton « Supprimer le dossier » de l'écran du dossier : le dossier va à la corbeille. */
export function SupprimerDossier({ supprimer, discret = false }: { supprimer: () => Promise<void>; discret?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      {discret ? (
        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => setOuvert(true)}>
          <Trash2 aria-hidden /> Supprimer le dossier
        </Button>
      ) : (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-destructive/20 bg-secondary p-4">
          <p className="text-sm text-muted-foreground">Le dossier supprimé reste 30 jours dans la corbeille, où vous pouvez le restaurer.</p>
          <Button variant="outline" className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setOuvert(true)}>
            <Trash2 aria-hidden /> Supprimer le dossier
          </Button>
        </div>
      )}
      <DialogueSuppression ouvert={ouvert} fermer={() => setOuvert(false)} supprimer={supprimer} />
    </>
  );
}
