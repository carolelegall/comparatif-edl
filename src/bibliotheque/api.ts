import { z } from "zod";
import {
  accepterPropositionVetuste, lireGrilleAgence, modifierVetusteAgence, refuserPropositionVetuste, retablirVetusteAgence,
} from "./vetuste-agence";
import { lireJson, montant, nombre, repondre, texteObligatoire } from "@/src/dossiers/api";
import {
  accepterProposition, refuserProposition,
  creerPosteAgence, creerPosteCommun, fixerPrixAgence, fixerTvaPoste, lireBibliotheque, lireCategories, modifierCategorie, modifierPosteAgence,
  modifierPosteCommun, supprimerPosteAgence, supprimerPosteCommun,
} from "./edition";

const id = z.string().min(1).max(64);
const champsPoste = {
  libelle: texteObligatoire(200),
  domaine: texteObligatoire(100),
  unite: texteObligatoire(20),
  prix: montant,
  surDevis: z.boolean(),
  categorieCode: texteObligatoire(64),
};
const pct = (libelle: string) =>
  nombre(`${libelle} invalide : saisissez un nombre.`).pipe(z.number().min(0, `${libelle} : 0 au moins.`).max(100, `${libelle} : 100 au plus.`));
const annees = (libelle: string) =>
  nombre(`${libelle} invalide : saisissez un nombre d'années.`).pipe(z.number().min(0, `${libelle} : 0 au moins.`).max(100, `${libelle} : 100 ans au plus.`));

const requete = z.discriminatedUnion("action", [
  // Agence : son prix pour un poste (null = retour au prix commun) ; ses postes à elle.
  z.strictObject({ action: z.literal("prix"), posteId: id, prix: montant.nullable().optional(), surDevis: z.boolean().nullable().optional() }),
  z.strictObject({ action: z.literal("creerPoste"), ...champsPoste }),
  // TVA d'un poste (agence) ou de la bibliothèque commune (administratrices, commune = true).
  z.strictObject({ action: z.literal("tva"), posteId: id, tva: z.number().int(), commune: z.boolean().optional() }),
  z.strictObject({ action: z.literal("modifierPoste"), posteId: id, ...z.object(champsPoste).partial().shape }),
  z.strictObject({ action: z.literal("supprimerPoste"), posteId: id }),
  // Nouveau prix commun proposé : accepter ou garder son prix (un poste, ou tous si posteId est absent).
  z.strictObject({ action: z.literal("accepterProposition"), posteId: id.optional() }),
  z.strictObject({ action: z.literal("refuserProposition"), posteId: id.optional() }),
  // Administratrices : bibliothèque commune et grille de vétusté.
  z.strictObject({ action: z.literal("modifierPosteCommun"), posteId: id, ...z.object(champsPoste).partial().shape }),
  z.strictObject({ action: z.literal("creerPosteCommun"), ...champsPoste }),
  z.strictObject({ action: z.literal("supprimerPosteCommun"), posteId: id }),
  // Grille de vétusté de l'agence.
  z.strictObject({
    action: z.literal("vetuste"), categorieId: id,
    dureeVieAns: annees("Durée de vie").optional(), franchiseAns: annees("Franchise").optional(),
    tauxAnnuel: pct("Taux annuel").optional(), partResiduelle: pct("Part résiduelle").optional(),
  }),
  z.strictObject({ action: z.literal("retablirVetuste"), categorieId: id }),
  z.strictObject({ action: z.literal("accepterPropositionVetuste"), categorieId: id.optional() }),
  z.strictObject({ action: z.literal("refuserPropositionVetuste"), categorieId: id.optional() }),
  z.strictObject({
    action: z.literal("modifierCategorie"), categorieId: id, libelle: texteObligatoire(200).optional(),
    dureeVieAns: annees("Durée de vie").optional(), franchiseAns: annees("Franchise").optional(),
    tauxAnnuel: pct("Taux annuel").optional(), partResiduelle: pct("Part résiduelle").optional(),
  }),
]);

const versPoste = (m: { libelle?: string; domaine?: string; unite?: string; prix?: number; surDevis?: boolean; categorieCode?: string }) => ({
  libelle: m.libelle, domaine: m.domaine, unite: m.unite, prixCentimes: m.prix, surDevis: m.surDevis, categorieCode: m.categorieCode,
});
const complet = (m: { libelle: string; domaine: string; unite: string; prix: number; surDevis: boolean; categorieCode: string }) => ({
  libelle: m.libelle, domaine: m.domaine, unite: m.unite, prixCentimes: m.prix, surDevis: m.surDevis, categorieCode: m.categorieCode,
});
const sansIndefinis = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

/** Une route pour la bibliothèque : chaque action renvoie la bibliothèque à jour de l'agence. */
export const bibliothequeApi = (agenceId: string, req: Request) =>
  repondre(async () => {
    const r = await lireJson(req, requete);
    switch (r.action) {
      case "prix": await fixerPrixAgence(agenceId, r.posteId, { prixCentimes: r.prix, surDevis: r.surDevis }); break;
      case "creerPoste": await creerPosteAgence(agenceId, complet(r)); break;
      case "tva": await fixerTvaPoste(agenceId, r.posteId, r.tva, r.commune ?? false); break;
      case "modifierPoste": await modifierPosteAgence(agenceId, r.posteId, sansIndefinis(versPoste(r))); break;
      case "supprimerPoste": await supprimerPosteAgence(agenceId, r.posteId); break;
      case "accepterProposition": await accepterProposition(agenceId, r.posteId ?? null); break;
      case "refuserProposition": await refuserProposition(agenceId, r.posteId ?? null); break;
      case "modifierPosteCommun": await modifierPosteCommun(agenceId, r.posteId, sansIndefinis(versPoste(r))); break;
      case "creerPosteCommun": await creerPosteCommun(agenceId, complet(r)); break;
      case "supprimerPosteCommun": await supprimerPosteCommun(agenceId, r.posteId); break;
      case "vetuste": {
        const { action: _a, categorieId, ...m } = r;
        void _a;
        await modifierVetusteAgence(agenceId, categorieId, sansIndefinis(m));
        return { grille: await lireGrilleAgence(agenceId) };
      }
      case "retablirVetuste": await retablirVetusteAgence(agenceId, r.categorieId); return { grille: await lireGrilleAgence(agenceId) };
      case "accepterPropositionVetuste": await accepterPropositionVetuste(agenceId, r.categorieId ?? null); return { grille: await lireGrilleAgence(agenceId) };
      case "refuserPropositionVetuste": await refuserPropositionVetuste(agenceId, r.categorieId ?? null); return { grille: await lireGrilleAgence(agenceId) };
      case "modifierCategorie": {
        const { action: _a, categorieId, ...m } = r;
        void _a;
        await modifierCategorie(agenceId, categorieId, sansIndefinis(m));
        return { categories: await lireCategories() };
      }
    }
    return await lireBibliotheque(agenceId);
  });
