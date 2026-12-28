import { z } from "zod";
import { recevoirUnFichier } from "@/src/fichiers/recevoir-un-fichier";
import { ETATS } from "./vue";
import { lireJson, montant, nombre, repondre, ErreurRequete, texteObligatoire } from "./api";
import { ajouterLigneVierge, deplacerLigne, modifierLigne } from "./edition";
import {
  choisirPhotos, importerPhoto, joindreDevis, retirerPhoto, supprimerLigneComplete,
} from "./pieces-jointes";

const MSG_PHOTO = "Format non accepté : JPEG ou PNG, 50 Mo maximum";
const MSG_DEVIS = "Format non accepté : le devis doit être un PDF de 50 Mo maximum";

const modification = z
  .strictObject({
    element: texteObligatoire(200),
    travaux: texteObligatoire(500),
    domaine: texteObligatoire(200),
    unite: texteObligatoire(20),
    etatEntree: z.enum(ETATS, { error: "État invalide." }),
    etatSortie: z.enum(ETATS, { error: "État invalide." }),
    prix: montant.nullable(),
    quantite: nombre("Quantité invalide : saisissez un nombre, par exemple 2,5.").pipe(
      z.number().gt(0, "Quantité invalide : elle doit être supérieure à 0.").max(1_000_000, "Quantité invalide : elle est trop élevée."),
    ),
    pct: nombre("Pourcentage invalide : saisissez un nombre entre 0 et 100.").pipe(
      z.number().min(0, "Pourcentage invalide : entre 0 et 100.").max(100, "Pourcentage invalide : entre 0 et 100."),
    ),
    surDevis: z.boolean(),
    montantDevis: montant.nullable(),
    aVerifier: z.boolean(),
    menage: z.strictObject({ piece: z.number().int().min(0), element: z.number().int().min(0), retire: z.boolean() }),
    ajoutMenage: z.strictObject({
      piece: texteObligatoire(100),
      texte: texteObligatoire(200),
      minutes: z.number({ error: "Temps invalide." }).int("Temps invalide : en minutes entières.").min(1, "Temps invalide : au moins 1 minute.").max(600, "Temps invalide : 600 minutes au plus."),
    }),
    tempsMenage: z.strictObject({
      piece: z.number().int().min(0),
      element: z.number().int().min(0),
      minutes: z.number({ error: "Temps invalide." }).int("Temps invalide : en minutes entières.").min(1, "Temps invalide : au moins 1 minute.").max(600, "Temps invalide : 600 minutes au plus."),
    }),
    detartrage: z.strictObject({ element: z.number().int().min(0), retire: z.boolean() }),
    ajoutDetartrage: z.strictObject({
      piece: texteObligatoire(100),
      texte: texteObligatoire(200),
      nombre: z.number({ error: "Nombre invalide." }).int("Nombre invalide : un nombre entier.").min(1, "Nombre invalide : au moins 1.").max(50, "Nombre invalide : 50 au plus."),
    }),
  })
  .partial()
  .refine((m) => Object.values(m).some((v) => v !== undefined), "Aucune modification demandée.");

export const patcherLigne = (agenceId: string, ligneId: string, req: Request) =>
  repondre(async () => ({ ligne: await modifierLigne(agenceId, ligneId, await lireJson(req, modification)) }));

const nouvelleLigne = z.strictObject({
  piece: texteObligatoire(100),
  posteId: z.string().min(1).max(64).optional(),
  element: z.string().trim().max(200).optional(),
});

export const ajouterLigneApi = (agenceId: string, dossierId: string, req: Request) =>
  repondre(async () => {
    const { piece, ...options } = await lireJson(req, nouvelleLigne);
    return { ligne: await ajouterLigneVierge(agenceId, dossierId, piece, options) };
  });

const deplacement = z.union([
  z.strictObject({ sens: z.enum(["haut", "bas"]) }),
  z.strictObject({ piece: texteObligatoire(100) }),
  z.strictObject({ versLigne: z.string().min(1).max(64) }),
]);

export const deplacerLigneApi = (agenceId: string, ligneId: string, req: Request) =>
  repondre(async () => ({ lignes: await deplacerLigne(agenceId, ligneId, await lireJson(req, deplacement)) }));

export const supprimerLigneApi = (agenceId: string, ligneId: string) =>
  repondre(async () => {
    await supprimerLigneComplete(agenceId, ligneId);
    return { ok: true };
  });

export const importerPhotoApi = (agenceId: string, ligneId: string, req: Request) =>
  repondre(async () => {
    const f = await recevoirUnFichier(req, ["image/jpeg", "image/png"], MSG_PHOTO);
    return { ligne: await importerPhoto(agenceId, ligneId, f.data) };
  });

const choixPhotos = z.strictObject({ photoIds: z.array(z.string().min(1).max(64)).max(500) });

export const choisirPhotosApi = (agenceId: string, ligneId: string, req: Request) =>
  repondre(async () => ({ ligne: await choisirPhotos(agenceId, ligneId, (await lireJson(req, choixPhotos)).photoIds) }));

export const retirerPhotoApi = (agenceId: string, ligneId: string, req: Request) =>
  repondre(async () => {
    const photoId = new URL(req.url).searchParams.get("photoId");
    if (!photoId) throw new ErreurRequete(400, "Photo non précisée.");
    return { ligne: await retirerPhoto(agenceId, ligneId, photoId) };
  });

export const joindreDevisApi = (agenceId: string, ligneId: string, req: Request) =>
  repondre(async () => {
    const f = await recevoirUnFichier(req, ["application/pdf"], MSG_DEVIS);
    return { ligne: await joindreDevis(agenceId, ligneId, f) };
  });
