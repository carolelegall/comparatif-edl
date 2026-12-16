import { sessionPerdue } from "./api-dossier";

const MESSAGES: Record<number, string> = {
  404: "Dossier introuvable.",
  500: "Le PDF n'a pas pu être généré. Réessayez dans un instant.",
  503: "La génération du PDF est momentanément indisponible. Réessayez dans un instant.",
};

/** Nom proposé par le serveur (`filename*` en UTF-8 de préférence, sinon `filename`). */
export function nomFichierDepuisEntete(entete: string | null): string | null {
  if (!entete) return null;
  const etoile = /filename\*=UTF-8''([^;]+)/i.exec(entete);
  if (etoile) {
    try {
      return decodeURIComponent(etoile[1].trim());
    } catch {
      /* repli sur filename */
    }
  }
  return /filename="([^"]+)"/i.exec(entete)?.[1] ?? null;
}

/**
 * Télécharge le PDF du dossier depuis un Blob, sous le nom donné par le serveur.
 * Renvoie un message d'erreur en français à montrer à l'utilisateur, ou null si le téléchargement a démarré
 * (ou si la session est perdue : la redirection vers la connexion est alors lancée).
 */
export async function telechargerPdf(dossierId: string, sorte: "imputations" | "securite" = "imputations"): Promise<string | null> {
  let rep: Response;
  try {
    rep = await fetch(`/api/dossiers/${dossierId}/pdf${sorte === "securite" ? "?document=securite" : ""}`, { cache: "no-store" });
  } catch {
    return "Connexion impossible. Vérifiez votre réseau.";
  }
  if (rep.status === 401) {
    sessionPerdue();
    return null;
  }
  if (!rep.ok) {
    const corps = await rep.json().catch(() => null);
    return corps?.erreur ?? MESSAGES[rep.status] ?? "Le PDF n'a pas pu être généré. Réessayez.";
  }
  const blob = await rep.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichierDepuisEntete(rep.headers.get("Content-Disposition")) ?? "imputations.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return null;
}
