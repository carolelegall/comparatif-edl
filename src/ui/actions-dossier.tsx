"use client";

import { Archive, ArchiveRestore, RotateCcw, Trash2, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import type { Rangement } from "@/src/dossiers/depot";
import { DialogueSuppression } from "./supprimer-dossier";

/** Boutons d'une ligne de la liste des dossiers : archiver, supprimer, restaurer… selon la liste affichée. */
export function ActionsDossier({ id, rangement }: { id: string; rangement: Rangement }) {
  const router = useRouter();
  const [suppression, setSuppression] = useState(false);

  async function appeler(url: string, init: RequestInit, message: string) {
    const rep = await fetch(url, init).catch(() => null);
    if (rep?.status === 401) return window.location.assign("/connexion?raison=session");
    if (!rep?.ok) return void toast.error("L'opération n'a pas abouti. Réessayez.");
    toast.success(message);
    router.refresh();
  }
  const archiver = (archive: boolean) =>
    appeler(`/api/dossiers/${id}/archive`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archive }) },
      archive ? "Dossier archivé." : "Dossier remis dans la liste principale.");

  const bouton = (libelle: string, Icone: LucideIcon, onClick: () => void, danger = false) => (
    <button
      type="button" onClick={onClick} title={libelle} aria-label={libelle}
      className={`rounded-md p-1.5 text-muted-foreground outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 ${danger ? "hover:bg-destructive/10 hover:text-destructive" : "hover:bg-accent hover:text-accent-foreground"}`}
    >
      <Icone className="size-4" aria-hidden />
    </button>
  );

  return (
    <div className="relative z-10 flex items-center justify-end gap-0.5">
      {rangement === "ACTIFS" && bouton("Archiver", Archive, () => archiver(true))}
      {rangement === "ARCHIVES" && bouton("Désarchiver", ArchiveRestore, () => archiver(false))}
      {rangement === "CORBEILLE" && bouton("Restaurer", RotateCcw, () => appeler(`/api/dossiers/${id}/restaurer`, { method: "POST" }, "Dossier restauré."))}
      {bouton(rangement === "CORBEILLE" ? "Effacer définitivement" : "Supprimer", Trash2, () => setSuppression(true), true)}
      <DialogueSuppression
        ouvert={suppression}
        fermer={() => setSuppression(false)}
        definitif={rangement === "CORBEILLE"}
        supprimer={async () => {
          await (rangement === "CORBEILLE"
            ? appeler(`/api/dossiers/${id}/definitif`, { method: "DELETE" }, "Dossier effacé définitivement.")
            : appeler(`/api/dossiers/${id}`, { method: "DELETE" }, "Dossier placé dans la corbeille (30 jours)."));
          setSuppression(false);
        }}
      />
    </div>
  );
}
