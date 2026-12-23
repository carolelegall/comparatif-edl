import type { CategorieVetuste, Poste } from "@prisma/client";
import { normaliserEtat, type Etat } from "@/src/domain/etats";
import { pctLocataire } from "@/src/domain/vetuste";
import type { Comparaison } from "@/src/ia/schemas";
import { calculerMenage, decouperTravaux, type DetailMenage, type PieceMenage } from "@/src/domain/menage";
import { plafondPiece } from "@/src/ia/nettoyage";
import { piecePropre } from "@/src/domain/pieces";
import { PALIERS_DETARTRAGE, texteDetartrage, type DetailDetartrage } from "@/src/domain/detartrage";
import type { NouvelleLigne } from "./depot";

export type LigneConstruite = NouvelleLigne & { photoRefs: string[] };

/** Poste ajouté par le code (jamais proposé à l'IA) : un forfait par corps de métier qui intervient. */
export const CODE_FORFAIT_DEPLACEMENT = "FORFAIT_PRISE_EN_CHARGE_ET_DEPLACEMENT";
export const MENTION_NON_DECRIT = "Élément non décrit à l'entrée : réputé en bon état (article 1731 du Code civil)";
export const PIECE_FRAIS_INTERVENTION = "Prise en charge et déplacement";

/** Le ménage est regroupé en une seule ligne pour tout le logement, dans sa propre rubrique. */
const MENAGE = { code: "MENAGE_A_L_HEURE", rubrique: "Ménage", element: "Ménage de l'ensemble du logement" };
/** Détartrage : l'IA compte les éléments entartrés par pièce ; un forfait unique selon le total (1-2, 3-7, 8 et plus). */
const DETARTRAGE = PALIERS_DETARTRAGE;


/** Corps de métier qui donnent lieu à un forfait de prise en charge et déplacement. */
const CORPS_AVEC_FORFAIT: { nom: string; motifs: RegExp }[] = [
  { nom: "Électricité", motifs: /electri/ },
  { nom: "Plomberie", motifs: /plomb/ },
  { nom: "Nettoyage", motifs: /nettoy|menage|hygien/ },
  { nom: "Serrurerie", motifs: /serrur/ },
  { nom: "Menuiserie", motifs: /menuis/ },
];

function corpsDeMetier(domaine: string): string | null {
  const d = domaine.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return CORPS_AVEC_FORFAIT.find((c) => c.motifs.test(d))?.nom ?? null;
}
type Constat = Comparaison["constats"][number];

/**
 * Transforme les constats proposés par l'IA en lignes chiffrées.
 * DEGRADATION, MANQUANT et NETTOYAGE deviennent des lignes chiffrées ; REPRIS_PROPRIETAIRE devient une ligne à 0 €,
 * 0 % locataire et « à vérifier » (l'agence contrôle que le propriétaire a bien récupéré l'objet) ; LAISSE_PAR_LOCATAIRE devient
 * une ligne « à vérifier » sans vétusté, prix et part locative laissés à l'agence ; le reste va dans `horsTableau`.
 */
export function construireLignes(
  c: Comparaison,
  ctx: { postes: Poste[]; categories: CategorieVetuste[]; dureeAnnees: number | null },
): { lignes: LigneConstruite[]; horsTableau: Constat[] } {
  const postes = new Map(ctx.postes.map((p) => [p.code, p]));
  const postesParId = new Map(ctx.postes.map((p) => [p.id, p]));
  const categories = new Map(ctx.categories.map((k) => [k.code, k]));
  const categoriesParId = new Map(ctx.categories.map((k) => [k.id, k]));
  const categorie = (code: string) => {
    const k = categories.get(code);
    if (!k) throw new Error(`Catégorie de vétusté introuvable : ${code}`);
    return k;
  };

  const ordresPieces = new Map<string, number>();
  // Rubriques qui ne sont pas des pièces (« Relevés de compteurs »…) : rangées sous « Logement ».
  c = { ...c, constats: c.constats.map((k) => ({ ...k, piece: piecePropre(k.piece) })) };
  for (const k of c.constats) if (!ordresPieces.has(k.piece)) ordresPieces.set(k.piece, ordresPieces.size);

  const compteurs = new Map<string, number>();
  /** Corps de métier ayant au moins une ligne due par le locataire, hors devis (dans l'ordre d'apparition). */
  const corpsChiffres = new Set<string>();
  const lignes: LigneConstruite[] = [];
  const horsTableau: Constat[] = [];

  for (const k of c.constats) {
    if (k.type === "USURE_NORMALE" || k.type === "SECURITE") {
      horsTableau.push(k);
      continue;
    }
    const reprisProprietaire = k.type === "REPRIS_PROPRIETAIRE";
    // Laissé par le locataire : ligne à vérifier, prix et part locative à saisir par l'agence, sans vétusté.
    const laisse = k.type === "LAISSE_PAR_LOCATAIRE";
    const poste = k.posteCode && !reprisProprietaire && !laisse ? postes.get(k.posteCode) : undefined;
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
    // Élément absent ou non décrit à l'entrée : réputé reçu en bon état (article 1731 du Code civil), et dit sur la ligne.
    const nonDecrit = normaliserEtat(k.etatEntreeLibelle) === "NC";
    const etatEntree: Etat = nonDecrit ? "BE" : normaliserEtat(k.etatEntreeLibelle);
    const quantiteValide = Number.isFinite(k.quantite) && k.quantite > 0;
    const ordre = compteurs.get(k.piece) ?? 0;
    compteurs.set(k.piece, ordre + 1);

    let prixUnitaireCentimes: number | null = null;
    let surDevis = false;
    let origine: LigneConstruite["origine"] = "ESTIME_IA";
    if (reprisProprietaire) {
      prixUnitaireCentimes = 0;
    } else if (laisse) {
      prixUnitaireCentimes = null;
    } else if (poste) {
      surDevis = poste.surDevisParDefaut;
      prixUnitaireCentimes = surDevis ? null : poste.prixCentimes;
      origine = surDevis ? "SUR_DEVIS" : "BIBLIOTHEQUE";
    } else if (k.prixEstimeEuros !== null && Number.isFinite(k.prixEstimeEuros) && k.prixEstimeEuros >= 0) {
      prixUnitaireCentimes = Math.round(k.prixEstimeEuros * 100);
    }
    const prixManquant = !poste && prixUnitaireCentimes === null && !laisse;
    const posteInconnu = !!k.posteCode && !poste && !reprisProprietaire && !laisse;

    lignes.push({
      piece: k.piece,
      ordrePiece: ordresPieces.get(k.piece)!,
      ordre,
      element: k.element,
      etatEntree,
      obsEntree: nonDecrit
        ? [MENTION_NON_DECRIT, k.observationEntree].filter(Boolean).join(" — ")
        : k.observationEntree,
      etatSortie: normaliserEtat(k.etatSortieLibelle),
      obsSortie: k.observationSortie,
      travaux: k.travaux,
      domaine: k.domaine,
      categorieId: cat.id,
      // Repris par le propriétaire : 0 % figé (pctModifie), pour qu'un changement de dates ne le recalcule pas.
      ...(reprisProprietaire || laisse ? { pctModifie: true } : {}),
      pctLocataire: reprisProprietaire ? 0 : laisse ? null : pctLocataire({ code: cat.code, libelle: cat.libelle, type: cat.type, dureeVieAns: cat.dureeVieAns, franchiseAns: cat.franchiseAns, tauxAnnuel: cat.tauxAnnuel, partResiduelle: cat.partResiduelle }, etatEntree, ctx.dureeAnnees),
      quantite: quantiteValide ? k.quantite : 1,
      unite: k.unite.trim() || "u",
      prixUnitaireCentimes,
      surDevis,
      origine,
      posteId: poste?.id ?? null,
      aVerifier: reprisProprietaire || laisse || k.incertain || nonDecrit || !quantiteValide || aVerifierCat || prixManquant || posteInconnu,
      photoRefs: k.photoRefs,
    });
  }
  regrouperMenage(lignes, postes.get(MENAGE.code));
  regrouperDetartrage(lignes, DETARTRAGE.map((d) => ({ min: d.min, poste: postes.get(d.code) })));
  // Un corps de métier ne donne lieu à un forfait que si le locataire lui doit réellement quelque chose (après vétusté).
  for (const l of lignes) {
    const corps = corpsDeMetier(l.posteId ? (postesParId.get(l.posteId)?.domaine ?? l.domaine) : l.domaine);
    if (corps && !l.surDevis && (l.prixUnitaireCentimes ?? 0) > 0 && (l.pctLocataire ?? 0) > 0) corpsChiffres.add(corps);
  }
  ajouterForfaitsDeplacement(lignes, corpsChiffres, postes, categoriesParId);
  lignes.sort((a, b) => a.ordrePiece - b.ordrePiece || a.ordre - b.ordre);
  return { lignes, horsTableau };
}

/**
 * Rubrique « Prise en charge et déplacement » : un forfait par corps de métier concerné (électricité, plomberie, nettoyage,
 * serrurerie, menuiserie). S'il y a plusieurs corps de métier, une ligne commune « Prise en charge et déplacement » s'y ajoute et toutes sont « à vérifier » :
 * l'agence garde soit la ligne commune, soit les forfaits par corps de métier, en supprimant les autres.
 */
function ajouterForfaitsDeplacement(
  lignes: LigneConstruite[],
  corpsChiffres: Set<string>,
  postes: Map<string, Poste>,
  categoriesParId: Map<string, CategorieVetuste>,
): void {
  const poste = postes.get(CODE_FORFAIT_DEPLACEMENT);
  const cat = poste && categoriesParId.get(poste.categorieId);
  if (!poste || !cat || corpsChiffres.size === 0) return;
  const ordrePiece = lignes.reduce((m, l) => Math.max(m, l.ordrePiece + 1), 0);
  const plusieurs = corpsChiffres.size > 1;
  const forfaits: { element: string; travaux: string; domaine: string }[] = [...corpsChiffres].map((corps) => ({
    element: `Prise en charge et déplacement — ${corps}`,
    travaux: `Forfait prise en charge et déplacement (${corps.toLowerCase()})`,
    domaine: corps,
  }));
  if (plusieurs) {
    forfaits.push({
      element: "Prise en charge et déplacement",
      travaux: `Prise en charge et déplacement (${[...corpsChiffres].map((c) => c.toLowerCase()).join(", ")}) : à garder à la place des lignes par corps de métier, ou à supprimer`,
      domaine: "Divers",
    });
  }
  forfaits.forEach((f, ordre) => {
    lignes.push({
      piece: PIECE_FRAIS_INTERVENTION,
      ordrePiece,
      ordre,
      element: f.element,
      etatEntree: "NC",
      obsEntree: null,
      etatSortie: "NC",
      obsSortie: null,
      travaux: f.travaux,
      domaine: f.domaine,
      categorieId: cat.id,
      pctLocataire: pctLocataire({ code: cat.code, libelle: cat.libelle, type: cat.type, dureeVieAns: cat.dureeVieAns, franchiseAns: cat.franchiseAns, tauxAnnuel: cat.tauxAnnuel, partResiduelle: cat.partResiduelle }, "NC", null),
      quantite: 1,
      unite: poste.unite,
      prixUnitaireCentimes: poste.surDevisParDefaut ? null : poste.prixCentimes,
      surDevis: poste.surDevisParDefaut,
      origine: poste.surDevisParDefaut ? "SUR_DEVIS" : "BIBLIOTHEQUE",
      posteId: poste.id,
      aVerifier: plusieurs,
      photoRefs: [],
    });
  });
}

/** Retire de `lignes` celles du poste donné (dans l'ordre) ; ordre de rubrique suivant pour la ligne de synthèse. */
function extraire(lignes: LigneConstruite[], posteIds: string[]): { retirees: LigneConstruite[]; ordrePiece: number } {
  const retirees = lignes.filter((l) => l.posteId !== null && l.posteId !== undefined && posteIds.includes(l.posteId));
  for (const l of retirees) lignes.splice(lignes.indexOf(l), 1);
  return { retirees, ordrePiece: lignes.reduce((m, l) => Math.max(m, l.ordrePiece + 1), 0) };
}


/** Ligne de synthèse construite à partir des lignes regroupées (constats et photos de toutes les pièces). */
function synthese(retirees: LigneConstruite[], champs: Partial<LigneConstruite>): LigneConstruite {
  const constats = retirees.map((l) => (l.obsSortie ? `${l.piece} : ${l.obsSortie}` : null)).filter(Boolean).join(" ; ");
  return {
    ...retirees[0],
    ordre: 0,
    etatEntree: "NC",
    obsEntree: null,
    etatSortie: "NC",
    obsSortie: constats || null,
    aVerifier: retirees.some((l) => l.aVerifier),
    photoRefs: retirees.flatMap((l) => l.photoRefs),
    ...champs,
  };
}

export { duree } from "@/src/domain/menage";

/**
 * Tout le ménage en UNE ligne : total des heures, détail pièce par pièce. Une pièce dont le temps dépasse son temps de
 * nettoyage complet (cuisine 1 h 30, salle de bains 55 min…) est ramenée à ce temps : « nettoyage de la pièce ».
 * Le détail par élément est conservé (detailMenage) : l'agence peut retirer un élément, le total est alors recalculé.
 */
function regrouperMenage(lignes: LigneConstruite[], poste: Poste | undefined): void {
  if (!poste) return;
  const { retirees, ordrePiece } = extraire(lignes, [poste.id]);
  if (retirees.length === 0) return;
  // Une pièce peut avoir plusieurs lignes : leurs éléments sont réunis avant de plafonner.
  const parPiece = new Map<string, PieceMenage>();
  for (const l of retirees) {
    const plafond = plafondPiece(l.piece);
    const p = parPiece.get(l.piece) ?? { piece: l.piece, plafondMinutes: plafond === null ? null : Math.round(plafond * 60), elements: [] };
    p.elements.push(...decouperTravaux(l.travaux, l.quantite));
    parPiece.set(l.piece, p);
  }
  const detailMenage: DetailMenage = { pieces: [...parPiece.values()] };
  const { heures, travaux } = calculerMenage(detailMenage);
  lignes.push(synthese(retirees, {
    piece: MENAGE.rubrique,
    ordrePiece,
    element: MENAGE.element,
    travaux,
    quantite: heures,
    unite: poste.unite,
    detailMenage,
  }));
}

/** Tout le détartrage en UNE ligne : le forfait du palier atteint par le nombre total d'éléments entartrés du logement. */
function regrouperDetartrage(lignes: LigneConstruite[], paliers: { min: number; poste: Poste | undefined }[]): void {
  const connus = paliers.filter((p): p is { min: number; poste: Poste } => !!p.poste);
  if (connus.length === 0) return;
  const { retirees, ordrePiece } = extraire(lignes, connus.map((p) => p.poste.id));
  if (retirees.length === 0) return;
  // Détail par élément conservé : l'agence peut en retirer ou en ajouter, le forfait est alors recalculé.
  const detailDetartrage: DetailDetartrage = {
    elements: retirees.map((l) => ({ piece: l.piece, texte: l.travaux, nombre: Math.max(1, Math.round(l.quantite)), retire: false })),
  };
  const elements = detailDetartrage.elements.reduce((t, e) => t + e.nombre, 0);
  const poste = [...connus].sort((x, y) => y.min - x.min).find((p) => elements >= p.min)?.poste ?? connus[0].poste;
  lignes.push(synthese(retirees, {
    piece: "Détartrage",
    ordrePiece,
    element: "Détartrage de l'ensemble du logement",
    travaux: texteDetartrage(detailDetartrage, poste.libelle),
    detailDetartrage,
    quantite: 1,
    unite: poste.unite,
    posteId: poste.id,
    prixUnitaireCentimes: poste.surDevisParDefaut ? null : poste.prixCentimes,
    surDevis: poste.surDevisParDefaut,
    origine: poste.surDevisParDefaut ? "SUR_DEVIS" : "BIBLIOTHEQUE",
  }));
}
