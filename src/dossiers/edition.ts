import type { Etat, Prisma } from "@prisma/client";
import { categoriesVetusteAgence, categorieVetusteAgence } from "@/src/bibliotheque/vetuste-agence";
import { prisma } from "@/src/db";
import { posteAgenceParCode, posteAgenceParId } from "@/src/bibliotheque/postes";
import { ajouterElementMenage, basculerElement, calculerMenage, lireDetailMenage, modifierTempsElement } from "@/src/domain/menage";
import {
  ajouterDetartrage, basculerDetartrage, detailDepuisTexte, lireDetailDetartrage, palierDetartrage, texteDetartrage, totalDetartrage, type DetailDetartrage,
} from "@/src/domain/detartrage";
import { plafondPiece } from "@/src/ia/nettoyage";
import { PIECE_FRAIS_INTERVENTION } from "./construire-lignes";
import { dureeOccupationAnnees } from "@/src/domain/duree";
import { pctLocataire } from "@/src/domain/vetuste";
import { ErreurRequete } from "./api";
import { ajouterLigne, majLigne, NonTrouve, type DonneesLigne } from "./depot";
import type { DossierVue, LigneVue } from "./vue";
import { dossierVue, inclureLigne, ligneVue, lireLigneVue } from "./vue-serveur";

const arrondi2 = (x: number) => Math.round(x * 100) / 100;

export type ModificationLigne = {
  element?: string;
  travaux?: string;
  domaine?: string;
  unite?: string;
  etatEntree?: Etat;
  etatSortie?: Etat;
  /** Prix unitaire TTC en centimes. */
  prix?: number | null;
  quantite?: number;
  /** Part locataire en %. */
  pct?: number;
  surDevis?: boolean;
  montantDevis?: number | null;
  aVerifier?: boolean;
  /** Ligne de ménage : retirer (ou remettre) un élément du détail ; heures et travaux sont recalculés. */
  menage?: { piece: number; element: number; retire: boolean };
  /** Ligne de ménage : ajouter un élément (pièce, texte, minutes) ; heures et travaux sont recalculés. */
  ajoutMenage?: { piece: string; texte: string; minutes: number };
  /** Ligne de ménage : changer le temps d'un élément (minutes) ; heures et travaux sont recalculés. */
  tempsMenage?: { piece: number; element: number; minutes: number };
  /** Ligne de détartrage : retirer (ou remettre) un élément ; forfait et travaux sont recalculés. */
  detartrage?: { element: number; retire: boolean };
  /** Ligne de détartrage : ajouter un élément entartré ; forfait et travaux sont recalculés. */
  ajoutDetartrage?: { piece: string; texte: string; nombre: number };
};

/** Applique les règles métier d'une modification de ligne (origine du prix, vétusté) puis renvoie la ligne à jour. */
export async function modifierLigne(agenceId: string, ligneId: string, m: ModificationLigne): Promise<LigneVue> {
  const l = await prisma.ligne.findFirst({
    where: { id: ligneId, dossier: { agenceId } },
    include: { categorie: true, poste: true, dossier: { select: { dateEntree: true, dateSortie: true } } },
  });
  if (!l) throw new NonTrouve("Ligne introuvable");

  const data: DonneesLigne = {};
  if (m.element !== undefined) data.element = m.element;
  if (m.travaux !== undefined) data.travaux = m.travaux;
  if (m.domaine !== undefined) data.domaine = m.domaine;
  if (m.unite !== undefined) data.unite = m.unite;
  if (m.etatSortie !== undefined) data.etatSortie = m.etatSortie;
  if (m.etatEntree !== undefined) data.etatEntree = m.etatEntree;
  if (m.aVerifier !== undefined) data.aVerifier = m.aVerifier;
  if (m.montantDevis !== undefined) data.montantDevisCentimes = m.montantDevis;

  const surDevis = m.surDevis ?? l.surDevis;
  if (m.prix !== undefined) {
    data.prixUnitaireCentimes = m.prix;
    if (!surDevis) data.origine = "MODIFIE";
  }
  if (m.quantite !== undefined) {
    data.quantite = m.quantite;
    if (!surDevis) data.origine = "MODIFIE";
  }
  if (m.surDevis !== undefined && m.surDevis !== l.surDevis) {
    data.surDevis = m.surDevis;
    if (m.surDevis) {
      data.origine = "SUR_DEVIS";
    } else {
      // Retour au prix : le prix de la bibliothèque est repris s'il n'y en a plus.
      // Prix de la bibliothèque de l'agence (son prix à elle si elle en a fixé un).
      const poste = l.posteId ? await posteAgenceParId(agenceId, l.posteId) : null;
      let prix = data.prixUnitaireCentimes ?? l.prixUnitaireCentimes;
      if (prix === null && poste && !poste.surDevisParDefaut) prix = poste.prixCentimes;
      data.prixUnitaireCentimes = prix;
      data.origine = poste && prix === poste.prixCentimes ? "BIBLIOTHEQUE" : "MODIFIE";
    }
  }

  if (m.pct !== undefined) {
    data.pctLocataire = arrondi2(m.pct);
    data.pctModifie = true;
  } else if (m.etatEntree !== undefined && !l.pctModifie) {
    const { annees } = dureeOccupationAnnees(l.dossier.dateEntree, l.dossier.dateSortie);
    const pct = pctLocataire(await categorieVetusteAgence(agenceId, l.categorie), m.etatEntree, annees);
    if (pct !== null) data.pctLocataire = pct;
  }

  if (m.menage !== undefined || m.ajoutMenage !== undefined || m.tempsMenage !== undefined) {
    const detail = lireDetailMenage(l.detailMenage);
    if (!detail) throw new ErreurRequete(400, "Cette ligne n'a pas de détail de ménage.");
    let nouveau = detail;
    if (m.menage !== undefined) {
      const bascule = basculerElement(detail, m.menage.piece, m.menage.element, m.menage.retire);
      if (!bascule) throw new ErreurRequete(400, "Élément de ménage introuvable.");
      nouveau = bascule;
    }
    if (m.tempsMenage !== undefined) {
      const change = modifierTempsElement(nouveau, m.tempsMenage.piece, m.tempsMenage.element, m.tempsMenage.minutes);
      if (!change) throw new ErreurRequete(400, "Élément de ménage introuvable.");
      nouveau = change;
    }
    if (m.ajoutMenage !== undefined) {
      const plafond = plafondPiece(m.ajoutMenage.piece);
      nouveau = ajouterElementMenage(nouveau, m.ajoutMenage, plafond === null ? null : Math.round(plafond * 60));
    }
    const { heures, travaux } = calculerMenage(nouveau);
    data.detailMenage = nouveau;
    data.quantite = heures;
    data.travaux = travaux;
  }

  if (m.detartrage !== undefined || m.ajoutDetartrage !== undefined) {
    // Ligne créée avant le détail par élément : il est reconstitué à partir du texte des travaux.
    const detail = lireDetailDetartrage(l.detailDetartrage) ?? (l.piece === "Détartrage" ? detailDepuisTexte(l.travaux) : null);
    if (!detail) throw new ErreurRequete(400, "Cette ligne n'a pas de détail de détartrage.");
    let nouveau: DetailDetartrage = detail;
    if (m.detartrage !== undefined) {
      const bascule = basculerDetartrage(detail, m.detartrage.element, m.detartrage.retire);
      if (!bascule) throw new ErreurRequete(400, "Élément de détartrage introuvable.");
      nouveau = bascule;
    }
    if (m.ajoutDetartrage !== undefined) nouveau = ajouterDetartrage(nouveau, m.ajoutDetartrage);
    Object.assign(data, await recalculerDetartrage(agenceId, nouveau, l));
  }

  await majLigne(agenceId, ligneId, data);
  const vue = await lireLigneVue(agenceId, ligneId);
  if (!vue) throw new NonTrouve("Ligne introuvable");
  return vue;
}

/**
 * Forfait de détartrage après modification du détail : poste du palier atteint, texte des travaux, et prix de la
 * bibliothèque si la ligne le suit encore (un prix saisi à la main ou un devis ne sont pas touchés ; aucun élément : 0 €).
 */
async function recalculerDetartrage(
  agenceId: string,
  detail: DetailDetartrage,
  l: { surDevis: boolean; origine: string; poste: { libelle: string } | null },
): Promise<DonneesLigne> {
  const total = totalDetartrage(detail);
  const poste = await posteAgenceParCode(agenceId, palierDetartrage(total));
  const data: DonneesLigne = { detailDetartrage: detail, travaux: texteDetartrage(detail, poste?.libelle ?? l.poste?.libelle ?? "forfait") };
  if (poste) data.posteId = poste.id;
  if (!l.surDevis && l.origine === "BIBLIOTHEQUE" && poste) data.prixUnitaireCentimes = total === 0 ? 0 : poste.prixCentimes;
  return data;
}

/** Blocs regroupés en fin de tableau : une nouvelle pièce se range avant eux, avec les autres pièces. */
const BLOCS_DE_FIN = new Set([PIECE_FRAIS_INTERVENTION, "Ménage", "Détartrage", "Ensemble du logement"]);

/**
 * Rang d'une pièce qui n'existe pas encore dans le dossier : après les autres pièces, avant les blocs de fin
 * (ménage, détartrage, prise en charge et déplacement), qui sont décalés d'un rang.
 */
async function placerNouvellePiece(
  db: Prisma.TransactionClient | typeof prisma, dossierId: string, piece: string, lignes: { piece: string; ordrePiece: number }[],
): Promise<number> {
  const max = (l: { ordrePiece: number }[]) => Math.max(-1, ...l.map((x) => x.ordrePiece));
  if (BLOCS_DE_FIN.has(piece)) return max(lignes) + 1;
  const rang = max(lignes.filter((x) => !BLOCS_DE_FIN.has(x.piece))) + 1;
  await db.ligne.updateMany({ where: { dossierId, ordrePiece: { gte: rang } }, data: { ordrePiece: { increment: 1 } } });
  return rang;
}

export type CibleDeplacement = { sens: "haut" | "bas" } | { piece: string } | { versLigne: string };

/**
 * Déplace une ligne : d'un rang dans sa pièce (échange avec sa voisine), ou dans une autre pièce (à la fin de celle-ci ;
 * une pièce nouvelle est créée avec les autres pièces). Renvoie les lignes dont la place a changé.
 * Les lignes regroupées (ménage, détartrage, prise en charge et déplacement) restent dans leur bloc.
 */
export async function deplacerLigne(agenceId: string, ligneId: string, cible: CibleDeplacement): Promise<LigneVue[]> {
  const l = await prisma.ligne.findFirst({ where: { id: ligneId, dossier: { agenceId } }, select: { id: true, dossierId: true, piece: true, ordre: true } });
  if (!l) throw new NonTrouve("Ligne introuvable");
  const changees = await prisma.$transaction(async (tx) => {
    const lignes = await tx.ligne.findMany({ where: { dossierId: l.dossierId }, select: { id: true, piece: true, ordrePiece: true, ordre: true } });
    if ("sens" in cible) {
      const voisines = lignes.filter((x) => x.piece === l.piece && (cible.sens === "haut" ? x.ordre < l.ordre : x.ordre > l.ordre));
      if (voisines.length === 0) return [];
      const v = voisines.reduce((a, b) => ((cible.sens === "haut" ? b.ordre > a.ordre : b.ordre < a.ordre) ? b : a));
      await tx.ligne.update({ where: { id: l.id }, data: { ordre: v.ordre } });
      await tx.ligne.update({ where: { id: v.id }, data: { ordre: l.ordre } });
      return [l.id, v.id];
    }
    if ("versLigne" in cible) {
      // Glisser-déposer : la ligne prend la place de la ligne visée (juste après si elle descend dans sa pièce, avant sinon).
      const t = lignes.find((x) => x.id === cible.versLigne);
      if (!t) throw new NonTrouve("Ligne introuvable");
      if (t.id === l.id) return [];
      if (BLOCS_DE_FIN.has(l.piece) || BLOCS_DE_FIN.has(t.piece)) throw new ErreurRequete(400, "Cette ligne reste dans son bloc.");
      const autres = lignes.filter((x) => x.piece === t.piece && x.id !== l.id).sort((a, b) => a.ordre - b.ordre);
      const i = autres.findIndex((x) => x.id === t.id) + (t.piece === l.piece && l.ordre < t.ordre ? 1 : 0);
      const ordonnees = [...autres.slice(0, i), { id: l.id }, ...autres.slice(i)];
      for (const [ordre, x] of ordonnees.entries()) {
        await tx.ligne.update({ where: { id: x.id }, data: x.id === l.id ? { piece: t.piece, ordrePiece: t.ordrePiece, ordre } : { ordre } });
      }
      return ordonnees.map((x) => x.id);
    }
    const piece = cible.piece.trim();
    if (!piece) throw new ErreurRequete(400, "Indiquez la pièce.");
    if (BLOCS_DE_FIN.has(l.piece) || BLOCS_DE_FIN.has(piece)) throw new ErreurRequete(400, "Cette ligne reste dans son bloc.");
    if (piece === l.piece) return [];
    const dansCible = lignes.filter((x) => x.piece === piece);
    const avant = new Map(lignes.map((x) => [x.id, x.ordrePiece]));
    const ordrePiece = dansCible[0]?.ordrePiece ?? (await placerNouvellePiece(tx, l.dossierId, piece, lignes));
    const ordre = Math.max(-1, ...dansCible.map((x) => x.ordre)) + 1;
    await tx.ligne.update({ where: { id: l.id }, data: { piece, ordrePiece, ordre } });
    const apres = await tx.ligne.findMany({ where: { dossierId: l.dossierId }, select: { id: true, ordrePiece: true } });
    return apres.filter((x) => x.id === l.id || avant.get(x.id) !== x.ordrePiece).map((x) => x.id);
  });
  const vues = await Promise.all(changees.map((id) => lireLigneVue(agenceId, id)));
  return vues.filter((v): v is LigneVue => v !== null);
}

/**
 * Ajoute une ligne à la fin d'une pièce (la pièce est créée si elle n'existe pas). Avec un poste de la bibliothèque de
 * l'agence, les travaux, le domaine, l'unité, le prix et la vétusté en sont repris ; sinon, ligne vierge.
 */
export async function ajouterLigneVierge(
  agenceId: string,
  dossierId: string,
  piece: string,
  options: { posteId?: string; element?: string } = {},
): Promise<LigneVue> {
  const dossier = await prisma.dossier.findFirst({
    where: { id: dossierId, agenceId },
    select: { dateEntree: true, dateSortie: true, lignes: { select: { piece: true, ordrePiece: true, ordre: true } } },
  });
  if (!dossier) throw new NonTrouve("Dossier introuvable");
  const dansPiece = dossier.lignes.filter((x) => x.piece === piece);
  const ordrePiece = dansPiece[0]?.ordrePiece ?? (await placerNouvellePiece(prisma, dossierId, piece, dossier.lignes));
  const ordre = Math.max(-1, ...dansPiece.map((x) => x.ordre)) + 1;
  const poste = options.posteId ? await posteAgenceParId(agenceId, options.posteId) : null;
  if (options.posteId && !poste) throw new NonTrouve("Poste introuvable");
  const categorie = poste
    ? await prisma.categorieVetuste.findUniqueOrThrow({ where: { id: poste.categorieId } })
    : await prisma.categorieVetuste.findUnique({ where: { code: "DEFAUT" } });
  if (!categorie) throw new Error("Catégorie de vétusté par défaut introuvable");
  const { annees } = dureeOccupationAnnees(dossier.dateEntree, dossier.dateSortie);
  const creee = await ajouterLigne(agenceId, dossierId, {
    piece, ordrePiece, ordre, element: options.element?.trim() || "Nouvel élément", etatEntree: "BE", etatSortie: "ME",
    travaux: poste?.libelle ?? "À préciser", domaine: poste?.domaine ?? "Divers", categorieId: categorie.id, quantite: 1,
    unite: poste?.unite ?? "u", pctLocataire: pctLocataire(await categorieVetusteAgence(agenceId, categorie), "BE", annees),
    ...(poste
      ? { posteId: poste.id, surDevis: poste.surDevisParDefaut, prixUnitaireCentimes: poste.surDevisParDefaut ? null : poste.prixCentimes, origine: poste.surDevisParDefaut ? "SUR_DEVIS" : "BIBLIOTHEQUE" }
      : { origine: "MODIFIE" as const }),
  });
  const vue = await lireLigneVue(agenceId, creee.id);
  if (!vue) throw new NonTrouve("Ligne introuvable");
  return vue;
}

export type ModificationEntete = {
  adresseLogement?: string | null;
  locataireNom?: string | null;
  proprietaireNom?: string | null;
  nom?: string | null;
  nouvelleAdresse?: string | null;
  dateEntree?: Date | null;
  dateSortie?: Date | null;
  depot?: number | null;
};

const CHAMP_A_VERIFIER: Record<keyof ModificationEntete, string> = {
  nom: "nom", adresseLogement: "adresseLogement", locataireNom: "locataireNom", proprietaireNom: "proprietaireNom", nouvelleAdresse: "nouvelleAdresse",
  dateEntree: "dateEntree", dateSortie: "dateSortie", depot: "depotCentimes",
};

/**
 * Modifie l'en-tête. Un champ corrigé n'est plus « à vérifier ». Si une date change, la part locataire des
 * lignes non modifiées à la main est recalculée (même transaction) ; si la durée est invalide, elle est conservée.
 */
export async function modifierEntete(
  agenceId: string,
  id: string,
  m: ModificationEntete,
): Promise<{ dossier: DossierVue; lignes: LigneVue[] }> {
  const modifiees = await prisma.$transaction(async (tx) => {
    const d = await tx.dossier.findFirst({ where: { id, agenceId } });
    if (!d) throw new NonTrouve("Dossier introuvable");
    const data: Prisma.DossierUpdateInput = {};
    if (m.adresseLogement !== undefined) data.adresseLogement = m.adresseLogement;
    if (m.locataireNom !== undefined) data.locataireNom = m.locataireNom;
    if (m.proprietaireNom !== undefined) data.proprietaireNom = m.proprietaireNom;
    if (m.nom !== undefined) data.nom = m.nom;
    if (m.nouvelleAdresse !== undefined) data.nouvelleAdresse = m.nouvelleAdresse;
    if (m.dateEntree !== undefined) data.dateEntree = m.dateEntree;
    if (m.dateSortie !== undefined) data.dateSortie = m.dateSortie;
    if (m.depot !== undefined) data.depotCentimes = m.depot;
    const corriges = (Object.keys(m) as (keyof ModificationEntete)[]).map((k) => CHAMP_A_VERIFIER[k]);
    const anciens = Array.isArray(d.champsAVerifier) ? (d.champsAVerifier as string[]) : [];
    data.champsAVerifier = anciens.filter((c) => !corriges.includes(c));
    await tx.dossier.update({ where: { id }, data });

    const ids: string[] = [];
    if (m.dateEntree !== undefined || m.dateSortie !== undefined) {
      const { annees, erreur } = dureeOccupationAnnees(
        m.dateEntree !== undefined ? m.dateEntree : d.dateEntree,
        m.dateSortie !== undefined ? m.dateSortie : d.dateSortie,
      );
      if (!erreur) {
        const lignes = await tx.ligne.findMany({ where: { dossierId: id, pctModifie: false }, include: { categorie: true } });
        const grille = new Map((await categoriesVetusteAgence(agenceId, {})).map((c) => [c.id, c]));
        for (const l of lignes) {
          const pct = pctLocataire(grille.get(l.categorieId) ?? l.categorie, l.etatEntree, annees);
          if (pct !== null && pct !== l.pctLocataire) {
            await tx.ligne.update({ where: { id: l.id }, data: { pctLocataire: pct } });
            ids.push(l.id);
          }
        }
      }
    }
    return ids;
  });

  const d = await prisma.dossier.findFirstOrThrow({ where: { id, agenceId } });
  const lignes = modifiees.length
    ? await prisma.ligne.findMany({ where: { id: { in: modifiees } }, include: inclureLigne })
    : [];
  return { dossier: dossierVue(d), lignes: lignes.map(ligneVue) };
}
