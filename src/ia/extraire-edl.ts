import { ErreurIA, type ClientIA, type EntreeExtraction } from "./client";
import { EdlExtrait } from "./schemas";

/** Appelle l'IA puis revalide la sortie (défense en profondeur, aussi valable pour le faux client). */
export async function extraireEdl(ia: ClientIA, entree: EntreeExtraction): Promise<EdlExtrait> {
  const brut = await ia.extraireEdl(entree);
  const r = EdlExtrait.safeParse(brut);
  if (!r.success) throw new ErreurIA("ILLISIBLE", "La réponse de l'IA ne respecte pas le format attendu.", { cause: r.error });
  return r.data;
}
