import type { CategorieVetuste, Poste } from "@prisma/client";
import { normaliserEtat } from "@/src/domain/etats";
import { pctLocataire } from "@/src/domain/vetuste";
import type { Comparaison } from "@/src/ia/schemas";
import type { NouvelleLigne } from "./depot";

export type LigneConstruite = NouvelleLigne & { photoRefs: string[] };
type Constat = Comparaison["constats"][number];

/**
 * Transforme les constats proposés par l'IA en lignes chiffrées.
 * DEGRADATION, MANQUANT et NETTOYAGE deviennent des lignes chiffrées ; REPRIS_PROPRIETAIRE devient une ligne à 0 €,
 * 0 % locataire et « à vérifier » (l'agence contrôle que le propriétaire a bien récupéré l'objet) ; le reste va dans `horsTableau`.
 */
export function construireLignes(
  c: Comparaison,
  ctx: { postes: Poste[]; categories: CategorieVetuste[]; dureeAnnees: number | null },
): { lignes: LigneConstruite[]; horsTableau: Constat[] } {
  const postes = new Map(ctx.postes.map((p) => [p.code, p]));
  const categories = new Map(ctx.categories.map((k) => [k.code, k]));
  const categoriesParId = new Map(ctx.categories.map((k) => [k.id, k]));
  const categorie = (code: string) => {
    const k = categories.get(code);
    if (!k) throw new Error(`Catégorie de vétusté introuvable : ${code}`);
    return k;
  };

  const ordresPieces = new Map<string, number>();
  for (const k of c.constats) if (!ordresPieces.has(k.piece)) ordresPieces.set(k.piece, ordresPieces.size);

  const compteurs = new Map<string, number>();
  const lignes: LigneConstruite[] = [];
  const horsTableau: Constat[] = [];

  for (const k of c.constats) {
    if (k.type === "USURE_NORMALE" || k.type === "SECURITE") {
      horsTableau.push(k);
      continue;
    }
    const reprisProprietaire = k.type === "REPRIS_PROPRIETAIRE";
    const poste = k.posteCode && !reprisProprietaire ? postes.get(k.posteCode) : undefined;
    let aVerifierCat = false;
    let cat: CategorieVetuste;
    if (k.type !== "DEGRADATION") {
      cat = categorie("SANS");
    } else if (poste) {
      cat = categoriesParId.get(poste.categorieId) ?? categorie("DEFAUT");
    } else if (categories.has(k.categorieCode)) {
      cat = categorie(k.categorieCode);
    } else {
      cat = categorie("DEFAUT");
      aVerifierCat = true;
    }
    const etatEntree = normaliserEtat(k.etatEntreeLibelle);
    const quantiteValide = Number.isFinite(k.quantite) && k.quantite > 0;
    const ordre = compteurs.get(k.piece) ?? 0;
    compteurs.set(k.piece, ordre + 1);

    let prixUnitaireCentimes: number | null = null;
    let surDevis = false;
    let origine: LigneConstruite["origine"] = "ESTIME_IA";
    if (reprisProprietaire) {
      prixUnitaireCentimes = 0;
    } else if (poste) {
      surDevis = poste.surDevisParDefaut;
      prixUnitaireCentimes = surDevis ? null : poste.prixCentimes;
      origine = surDevis ? "SUR_DEVIS" : "BIBLIOTHEQUE";
    } else if (k.prixEstimeEuros !== null && Number.isFinite(k.prixEstimeEuros) && k.prixEstimeEuros >= 0) {
      prixUnitaireCentimes = Math.round(k.prixEstimeEuros * 100);
    }
    const prixManquant = !poste && prixUnitaireCentimes === null;
    const posteInconnu = !!k.posteCode && !poste && !reprisProprietaire;

    lignes.push({
      piece: k.piece,
      ordrePiece: ordresPieces.get(k.piece)!,
      ordre,
      element: k.element,
      etatEntree,
      obsEntree: k.observationEntree,
      etatSortie: normaliserEtat(k.etatSortieLibelle),
      obsSortie: k.observationSortie,
      travaux: k.travaux,
      domaine: k.domaine,
      categorieId: cat.id,
      // Repris par le propriétaire : 0 % figé (pctModifie), pour qu'un changement de dates ne le recalcule pas.
      ...(reprisProprietaire ? { pctModifie: true } : {}),
      pctLocataire: reprisProprietaire ? 0 : pctLocataire({ code: cat.code, libelle: cat.libelle, type: cat.type, dureeVieAns: cat.dureeVieAns }, etatEntree, ctx.dureeAnnees),
      quantite: quantiteValide ? k.quantite : 1,
      unite: k.unite.trim() || "u",
      prixUnitaireCentimes,
      surDevis,
      origine,
      posteId: poste?.id ?? null,
      aVerifier: reprisProprietaire || k.incertain || etatEntree === "NC" || !quantiteValide || aVerifierCat || prixManquant || posteInconnu,
      photoRefs: k.photoRefs,
    });
  }
  lignes.sort((a, b) => a.ordrePiece - b.ordrePiece || a.ordre - b.ordre);
  return { lignes, horsTableau };
}
