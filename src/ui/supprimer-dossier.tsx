"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Suppression définitive du dossier, après confirmation par la saisie de « SUPPRIMER ». */
export function SupprimerDossier({ supprimer, discret = false }: { supprimer: () => Promise<void>; discret?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [envoi, setEnvoi] = useState(false);

  return (
    <>
      {discret ? (
        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => { setSaisie(""); setOuvert(true); }}>
          <Trash2 aria-hidden /> Supprimer le dossier
        </Button>
      ) : (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-destructive/20 p-4">
          <p className="text-sm text-muted-foreground">La suppression efface le dossier, ses documents et ses photos.</p>
          <Button variant="outline" className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setSaisie(""); setOuvert(true); }}>
            <Trash2 aria-hidden /> Supprimer le dossier
          </Button>
        </div>
      )}
      <Dialog open={ouvert} onOpenChange={(o) => !envoi && setOuvert(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Supprimer ce dossier ?</DialogTitle>
            <DialogDescription>Cette action est définitive : le dossier, ses documents, ses photos et ses devis seront supprimés.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="confirmation-suppression" className="text-sm font-medium">Saisissez SUPPRIMER pour confirmer</label>
            <Input id="confirmation-suppression" autoComplete="off" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOuvert(false)} disabled={envoi}>Annuler</Button>
            <Button
              variant="destructive"
              disabled={saisie !== "SUPPRIMER" || envoi}
              onClick={async () => {
                setEnvoi(true);
                await supprimer();
                setEnvoi(false);
              }}
            >
              {envoi && <Loader2 className="animate-spin" aria-hidden />} Supprimer définitivement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
