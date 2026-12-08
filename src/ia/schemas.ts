import { z } from "zod";

export const EdlExtrait = z.object({
  logiciel: z.string().nullable(),
  adresseLogement: z.string().nullable(),
  locataireNom: z.string().nullable(),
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
