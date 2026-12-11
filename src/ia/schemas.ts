import { z } from "zod";

export const EdlExtrait = z.object({
  logiciel: z.string().nullable(),
  adresseLogement: z.string().nullable(),
  locataireNom: z.string().nullable(),
  proprietaireNom: z.string().nullable(), // bailleur ou propriétaire
  nouvelleAdresseLocataire: z.string().nullable(),
  dateEtatDesLieux: z.string().nullable(), // AAAA-MM-JJ
  dateEntreeDansLesLieux: z.string().nullable(), // AAAA-MM-JJ
  depotGarantieEuros: z.number().nullable(),
  champsIncertains: z.array(z.string()),
  pieces: z.array(
    z.object({
      nom: z.string(),
      elements: z.array(
        z.object({
          nom: z.string(),
          etatLibelle: z.string(),
          observation: z.string().nullable(),
          photoRefs: z.array(z.string()),
        }),
      ),
    }),
  ),
});
export type EdlExtrait = z.infer<typeof EdlExtrait>;

export const Comparaison = z.object({
  constats: z.array(
    z.object({
      piece: z.string(),
      element: z.string(),
      type: z.enum(["DEGRADATION", "USURE_NORMALE", "MANQUANT", "NETTOYAGE", "SECURITE", "REPRIS_PROPRIETAIRE", "LAISSE_PAR_LOCATAIRE"]),
      etatEntreeLibelle: z.string(),
      observationEntree: z.string().nullable(),
      etatSortieLibelle: z.string(),
      observationSortie: z.string().nullable(),
      travaux: z.string(),
      domaine: z.string(),
      categorieCode: z.string(),
      posteCode: z.string().nullable(),
      quantite: z.number(),
      unite: z.string(),
      prixEstimeEuros: z.number().nullable(),
      photoRefs: z.array(z.string()),
      incertain: z.boolean(),
    }),
  ),
});
export type Comparaison = z.infer<typeof Comparaison>;

export type EntreeComparaison = {
  entree: EdlExtrait;
  sortie: EdlExtrait;
  postes: { code: string; libelle: string; unite: string; domaine: string }[];
  categories: { code: string; libelle: string }[];
};
