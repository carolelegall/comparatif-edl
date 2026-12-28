import { randomUUID } from "node:crypto";
import { categoriesVetusteAgence } from "@/src/bibliotheque/vetuste-agence";
import { Prisma, type EtapeAnalyse } from "@prisma/client";
import { prisma } from "@/src/db";
import { construireLignes } from "@/src/dossiers/construire-lignes";
import { dureeOccupationAnnees } from "@/src/domain/duree";
import { DELAI_ANALYSE_PERIMEE_MS } from "@/src/domain/statuts";
import { BUDGET_ANALYSE_MS } from "./limites";
import { extrairePhotosPdf, versJpeg } from "@/src/fichiers/images-pdf";
import { ErreurIA, type ClientIA, type ConsommationAppel, type OptionsAppel, type Role } from "@/src/ia/client";
import { coutMicroUsd } from "@/src/ia/tarifs";
import { postesAgence } from "@/src/bibliotheque/postes";
import type { EdlExtrait } from "@/src/ia/schemas";
import { dedoublonnerLectures, empreinte } from "@/src/ia/dedoublonner";
import { clesPhoto, cleMiniature, fabriquerMiniature } from "@/src/fichiers/miniature";
import { cleFichier, stockage } from "@/src/stockage/stockage";

const MSG_ILLISIBLE = "Le document n'a pas pu être lu. Vérifiez qu'il s'agit bien d'un état des lieux lisible.";
const MSG_INDISPONIBLE = "Le service d'analyse est momentanément indisponible. Réessayez.";
const MSG_INVERSE = "Les dates semblent inversées : vérifiez que les documents sont dans les bonnes zones";
/** Début du message d'échec quand l'entrée et la sortie ont été déposées à l'envers (l'écran propose alors de les inverser). */
export const MSG_DOCUMENTS_INVERSES = "L'état des lieux d'entrée et celui de sortie semblent inversés";

/** Erreur dont le message est déjà destiné à l'utilisateur. */
class ErreurAnalyse extends Error {}
/** Cette exécution n'est plus propriétaire de l'analyse (une autre l'a reprise) : on annule sans rien écraser. */
class AnalyseReprise extends Error {}

const CHAMPS_DOSSIER: Record<string, string> = {
  nouvelleAdresseLocataire: "nouvelleAdresse",
  adresseLogement: "adresseLogement",
  locataireNom: "locataireNom",
  proprietaireNom: "proprietaireNom",
  depotGarantieEuros: "depotCentimes",
  dateEntreeDansLesLieux: "dateEntree",
};
/** Nom du champ du dossier correspondant à un champ incertain de l'extraction (inconnu : conservé tel quel). */
function champDossier(role: Role, nom: string): string {
  if (nom === "dateEtatDesLieux") return role === "ENTREE" ? "dateEntree" : "dateSortie";
  return CHAMPS_DOSSIER[nom] ?? nom;
}

type PhotoAEnregistrer = { id: string; cle: string; page: number; refIA: string; documentId: string };
type LectureRole = { edl: EdlExtrait; photos: PhotoAEnregistrer[]; avertissements: string[]; refsRetirees: number };

function fusionner(edls: EdlExtrait[]): EdlExtrait {
  const premier = <K extends keyof EdlExtrait>(k: K) => (edls.map((e) => e[k]).find((v) => v !== null) ?? null) as EdlExtrait[K];
  return {
    logiciel: premier("logiciel"),
    adresseLogement: premier("adresseLogement"),
    locataireNom: premier("locataireNom"),
    proprietaireNom: premier("proprietaireNom"),
    nouvelleAdresseLocataire: premier("nouvelleAdresseLocataire"),
    dateEtatDesLieux: premier("dateEtatDesLieux"),
    dateEntreeDansLesLieux: premier("dateEntreeDansLesLieux"),
    depotGarantieEuros: premier("depotGarantieEuros"),
    champsIncertains: [...new Set(edls.flatMap((e) => e.champsIncertains))],
    pieces: edls.flatMap((e) => e.pieces),
  };
}

/** « AAAA-MM-JJ » → minuit UTC ; null si absent, `invalide` si présent mais incorrect. */
function lireDate(v: string | null): { date: Date | null; invalide: boolean } {
  if (!v) return { date: null, invalide: false };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (m) {
    const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const d = new Date(Date.UTC(a, mo - 1, j));
    if (d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j) return { date: d, invalide: false };
  }
  return { date: null, invalide: true };
}

/** Lit les documents d'un rôle (dans l'ordre de création), enregistre les photos en stockage et interroge l'IA. */
async function lireRole(
  role: Role,
  docs: { id: string; cle: string; mime: string; nomFichier: string }[],
  agenceId: string,
  dossierId: string,
  ia: ClientIA,
  ecrites: string[],
  options: OptionsAppel & { signal: AbortSignal },
): Promise<LectureRole> {
  const prefixe = role === "ENTREE" ? "E" : "S";
  const edls: EdlExtrait[] = [];
  const photos: PhotoAEnregistrer[] = [];
  const avertissements: string[] = [];
  let refsRetirees = 0;
  let n = 0;

  const deja = new Set<string>();
  const lus: string[] = [];
  for (const doc of docs) {
    options.signal.throwIfAborted();
    const data = await stockage().lire(doc.cle);
    // Fichier déposé deux fois à l'identique : lu une seule fois.
    const e = empreinte(data);
    if (deja.has(e)) {
      avertissements.push(`« ${doc.nomFichier} » a été déposé deux fois : il n'est lu qu'une fois.`);
      continue;
    }
    deja.add(e);
    lus.push(doc.nomFichier);
    const estPdf = doc.mime === "application/pdf";
    let extraites: { page: number; data: Buffer }[];
    if (estPdf) {
      const r = await extrairePhotosPdf(data);
      if (r.avertissement) avertissements.push(r.avertissement);
      extraites = r.photos;
    } else {
      extraites = [{ page: 1, data: await versJpeg(data) }];
    }

    const lot: PhotoAEnregistrer[] = [];
    const pourIA: { ref: string; page: number; jpeg: Buffer }[] = [];
    for (const p of extraites) {
      const cle = cleFichier(agenceId, dossierId, randomUUID(), "jpg");
      await stockage().ecrire(cle, p.data, "image/jpeg");
      ecrites.push(cle);
      try {
        await stockage().ecrire(cleMiniature(cle), await fabriquerMiniature(p.data), "image/jpeg");
        ecrites.push(cleMiniature(cle));
      } catch (e) {
        console.error("Miniature non créée (elle sera fabriquée à la demande)", e);
      }
      const refIA = `${prefixe}${++n}`;
      lot.push({ id: randomUUID(), cle, page: p.page, refIA, documentId: doc.id });
      pourIA.push({ ref: refIA, page: p.page, jpeg: p.data });
    }
    photos.push(...lot);

    edls.push(
      await ia.extraireEdl({
        role,
        pdf: estPdf ? data : null,
        image: estPdf ? null : { data, mime: doc.mime === "image/png" ? "image/png" : "image/jpeg" },
        photos: pourIA,
      }, options),
    );
    refsRetirees += ia.refsRetireesDernierAppel?.().length ?? 0;
  }
  // Deux versions d'une même page (manuscrite et tapée…) : on garde la lecture la plus complète.
  const { gardes, ecartes } = dedoublonnerLectures(edls);
  for (const i of ecartes) {
    avertissements.push(`« ${lus[i]} » semble être une autre version d'une page déjà lue : il n'est pas pris en compte.`);
  }
  return { edl: fusionner(gardes.map((i) => edls[i])), photos, avertissements, refsRetirees };
}

function messageUtilisateur(err: unknown): string {
  if (err instanceof ErreurAnalyse) return err.message;
  if (err instanceof ErreurIA) {
    if (err.code === "REFUS" || err.code === "ILLISIBLE") return MSG_ILLISIBLE;
    if (err.code === "TROP_VOLUMINEUX" || err.code === "CREDITS") return err.message;
    return MSG_INDISPONIBLE;
  }
  console.error("Analyse : erreur inattendue", err);
  return MSG_INDISPONIBLE;
}

/**
 * Analyse complète d'un dossier (accès système : ne touche que les lignes de ce dossier).
 * Ne lève pas d'exception d'analyse : l'échec est enregistré sur le dossier.
 * `reessayer` indique une panne qui justifie une nouvelle tentative de la file.
 */
export async function analyserDossier(
  dossierId: string,
  ia: ClientIA,
  { derniereTentative = true, signal: signalTache }: { derniereTentative?: boolean; signal?: AbortSignal } = {},
): Promise<{ reessayer: boolean }> {
  const debut = new Date();
  // Interrompue par la file (tâche expirée ou arrêt du travailleur) ou par le budget global de l'analyse.
  const budget = AbortSignal.timeout(BUDGET_ANALYSE_MS);
  const signal = signalTache ? AbortSignal.any([signalTache, budget]) : budget;
  const ecrites: string[] = []; // fichiers écrits par cette exécution (nettoyés en cas d'échec)
  let reclame = false;
  try {
    // Réclamation : une seule exécution à la fois, et seulement d'une analyse demandée (EN_ATTENTE : création, relance,
    // nouvelle tentative) ou d'une analyse EN_COURS périmée / sans date de début (exécution disparue).
    // Jamais TERMINEE (une tentative tardive effacerait le travail de l'agence) ni ECHEC (il faut passer par « Relancer »).
    const { count } = await prisma.dossier.updateMany({
      where: {
        id: dossierId,
        OR: [
          { analyse: "EN_ATTENTE" },
          { analyse: "EN_COURS", analyseDebutLe: null },
          { analyse: "EN_COURS", analyseDebutLe: { lt: new Date(debut.getTime() - DELAI_ANALYSE_PERIMEE_MS) } },
        ],
      },
      data: { analyse: "EN_COURS", erreurAnalyse: null, analyseDebutLe: debut, analyseEtape: null, analyseDemandeeLe: null },
    });
    if (count === 0) {
      // Dossier supprimé, déjà analysé ou analyse déjà en cours ailleurs : rien à faire, rien à réessayer.
      return { reessayer: false };
    }
    reclame = true;

    const dossier = await prisma.dossier.findUniqueOrThrow({
      where: { id: dossierId },
      include: { documents: { where: { type: { in: ["ENTREE", "SORTIE"] } }, orderBy: [{ creeLe: "asc" }, { id: "asc" }] } },
    });
    const docsDe = (t: "ENTREE" | "SORTIE") => dossier.documents.filter((d) => d.type === t);
    if (docsDe("ENTREE").length === 0 || docsDe("SORTIE").length === 0) {
      throw new ErreurAnalyse("Il manque l'état des lieux d'entrée ou de sortie.");
    }
    // Étape affichée à l'utilisateur ; gardée par la réclamation de cette exécution comme les autres écritures.
    const etape = async (e: EtapeAnalyse) => {
      await prisma.dossier.updateMany({ where: { id: dossierId, analyseDebutLe: debut, analyse: "EN_COURS" }, data: { analyseEtape: e } });
    };
    // Chaque appel réussi à l'IA est enregistré pour suivre la dépense de l'agence (et fixer les tarifs).
    const surConsommation = async (c: ConsommationAppel) => {
      await prisma.consommationIA.create({
        data: {
          agenceId: dossier.agenceId, dossierId, analyseLe: debut, etape: c.etape, modele: c.modele,
          jetonsEntree: c.entree, jetonsSortie: c.sortie, cacheLecture: c.cacheLecture, cacheEcriture: c.cacheEcriture,
          coutMicroUsd: coutMicroUsd(c.modele, { entree: c.entree, sortie: c.sortie, cacheLecture: c.cacheLecture, cacheEcriture: c.cacheEcriture }),
          dureeMs: c.dureeMs,
        },
      });
    };
    const lire = (role: Role) => lireRole(role, docsDe(role), dossier.agenceId, dossierId, ia, ecrites, { signal, surConsommation });
    // Un client qui garde un état par appel (refs retirées) ne tolère pas deux lectures simultanées.
    await etape("LECTURE_ENTREE");
    let entree: LectureRole;
    let sortie: LectureRole;
    if (ia.refsRetireesDernierAppel) {
      entree = await lire("ENTREE");
      await etape("LECTURE_SORTIE");
      sortie = await lire("SORTIE");
    } else {
      [entree, sortie] = await Promise.all([
        lire("ENTREE").then(async (r) => (await etape("LECTURE_SORTIE"), r)),
        lire("SORTIE"),
      ]);
    }

    // Documents déposés à l'envers (l'« entrée » est datée après la « sortie ») : arrêt avant la comparaison, la partie la plus
    // coûteuse, avec un message clair ; l'écran propose d'inverser les documents et de relancer.
    const dateDoc = (r: LectureRole) => lireDate(r.edl.dateEtatDesLieux).date;
    const de = dateDoc(entree);
    const ds = dateDoc(sortie);
    if (de && ds && de.getTime() > ds.getTime()) {
      throw new ErreurAnalyse(`${MSG_DOCUMENTS_INVERSES} : le document déposé en entrée est daté du ${de.toLocaleDateString("fr-FR", { timeZone: "UTC" })}, celui déposé en sortie du ${ds.toLocaleDateString("fr-FR", { timeZone: "UTC" })}. Inversez-les puis relancez l'analyse.`);
    }

    const avertissements = [...entree.avertissements, ...sortie.avertissements];
    const retirees = entree.refsRetirees + sortie.refsRetirees;
    if (retirees > 0) {
      avertissements.push(
        retirees === 1
          ? "1 photo n'a pas pu être envoyée à l'analyse (volume trop important)"
          : `${retirees} photos n'ont pas pu être envoyées à l'analyse (volume trop important)`,
      );
    }

    const champsAVerifier = new Set([
      ...entree.edl.champsIncertains.map((c) => champDossier("ENTREE", c)),
      ...sortie.edl.champsIncertains.map((c) => champDossier("SORTIE", c)),
    ]);
    const dateEntreeIA =
      [entree.edl.dateEtatDesLieux, entree.edl.dateEntreeDansLesLieux, sortie.edl.dateEntreeDansLesLieux]
        .map(lireDate)
        .find((d) => d.date)?.date ?? null;
    const dateSortieIA = lireDate(sortie.edl.dateEtatDesLieux).date;
    if (!dateEntreeIA) champsAVerifier.add("dateEntree");
    if (!dateSortieIA) champsAVerifier.add("dateSortie");
    const dateEntree = dateEntreeIA ?? dossier.dateEntree;
    const dateSortie = dateSortieIA ?? dossier.dateSortie;
    const duree = dureeOccupationAnnees(dateEntree, dateSortie);
    if (duree.erreur === "SORTIE_AVANT_ENTREE") avertissements.push(MSG_INVERSE);

    const [postes, categories] = await Promise.all([postesAgence(dossier.agenceId), categoriesVetusteAgence(dossier.agenceId)]);
    await etape("COMPARAISON");
    signal.throwIfAborted();
    const comparaison = await ia.comparer({
      entree: entree.edl,
      sortie: sortie.edl,
      postes: postes.map((p) => ({ code: p.code, libelle: p.libelle, unite: p.unite, domaine: p.domaine })),
      categories: categories.map((c) => ({ code: c.code, libelle: c.libelle })),
    }, { signal, surConsommation });
    const { lignes, horsTableau } = construireLignes(comparaison, { postes, categories, dureeAnnees: duree.annees });

    const depotEuros = entree.edl.depotGarantieEuros ?? sortie.edl.depotGarantieEuros;
    const photos = [...entree.photos, ...sortie.photos];
    const parRef = new Map(photos.map((p) => [p.refIA, p.id]));

    const anciennes = await prisma.$transaction(
      async (tx) => {
        const anciennes = await tx.photo.findMany({ where: { dossierId, source: "EXTRAITE" }, select: { cle: true } });
        // Garde : seule l'exécution qui détient la réclamation peut publier son résultat.
        const resultatIA: Prisma.InputJsonValue = JSON.parse(JSON.stringify({ horsTableau, entree: entree.edl, sortie: sortie.edl }));
        const { count } = await tx.dossier.updateMany({
          where: { id: dossierId, analyseDebutLe: debut },
          data: {
            adresseLogement: entree.edl.adresseLogement ?? sortie.edl.adresseLogement ?? dossier.adresseLogement,
            locataireNom: entree.edl.locataireNom ?? sortie.edl.locataireNom ?? dossier.locataireNom,
            proprietaireNom: entree.edl.proprietaireNom ?? sortie.edl.proprietaireNom ?? dossier.proprietaireNom,
            nouvelleAdresse: sortie.edl.nouvelleAdresseLocataire ?? entree.edl.nouvelleAdresseLocataire ?? dossier.nouvelleAdresse,
            dateEntree,
            dateSortie,
            depotCentimes: dossier.depotCentimes ?? (depotEuros !== null ? Math.round(depotEuros * 100) : null),
            champsAVerifier: [...champsAVerifier],
            avertissements,
            resultatIA,
            suiviSecurite: Prisma.DbNull, // nouvelle analyse : nouveaux points de sécurité
            analyse: "TERMINEE",
            analyseEtape: null,
            erreurAnalyse: null,
            analyseTermineeLe: new Date(),
            statut: "A_TRAITER",
          },
        });
        if (count === 0) throw new AnalyseReprise();
        await tx.agence.update({ where: { id: dossier.agenceId }, data: { analysesReussies: { increment: 1 } } });

        await tx.ligne.deleteMany({ where: { dossierId } });
        await tx.photo.deleteMany({ where: { dossierId, source: "EXTRAITE" } });
        await tx.photo.createMany({
          data: photos.map((p) => ({ id: p.id, dossierId, documentId: p.documentId, cle: p.cle, page: p.page, source: "EXTRAITE" as const, refIA: p.refIA })),
        });
        for (const { photoRefs, ...l } of lignes) {
          const creee = await tx.ligne.create({ data: { ...l, dossierId } });
          const ids = [...new Set(photoRefs.flatMap((r) => parRef.get(r) ?? []))];
          if (ids.length) await tx.lignePhoto.createMany({ data: ids.map((photoId) => ({ ligneId: creee.id, photoId })) });
        }
        return anciennes;
      },
      { timeout: 60_000, maxWait: 10_000 },
    );

    for (const a of anciennes) for (const c of clesPhoto(a.cle)) await stockage().supprimer(c).catch((e) => console.error("Suppression d'une ancienne photo impossible", e));
    return { reessayer: false };
  } catch (err) {
    for (const cle of ecrites) await stockage().supprimer(cle).catch(() => {});
    if (err instanceof AnalyseReprise) return { reessayer: false };
    // Dossier supprimé pendant l'analyse : plus personne à informer, et rien à réessayer.
    if (reclame && !(await prisma.dossier.findUnique({ where: { id: dossierId }, select: { id: true } }).catch(() => ({ id: dossierId })))) {
      return { reessayer: false };
    }
    const message = messageUtilisateur(err);
    const reessayer = !(err instanceof ErreurAnalyse) && !(err instanceof ErreurIA && err.code !== "TECHNIQUE");
    if (reclame) {
      try {
        // Conditionnel : une exécution périmée n'écrase pas le résultat d'une plus récente.
        // Si la file va réessayer, le dossier repasse en attente (pas d'échec affiché pendant la nouvelle tentative).
        const data =
          reessayer && !derniereTentative
            ? { analyse: "EN_ATTENTE" as const, erreurAnalyse: null, analyseEtape: null, analyseDebutLe: null, analyseDemandeeLe: new Date() }
            : { analyse: "ECHEC" as const, erreurAnalyse: message, analyseEtape: null };
        await prisma.dossier.updateMany({ where: { id: dossierId, analyseDebutLe: debut }, data });
      } catch (e) {
        console.error("Analyse : impossible d'enregistrer l'échec", e);
      }
    } else {
      throw err; // dossier introuvable ou base indisponible avant la réclamation : la file réessaiera
    }
    return { reessayer };
  }
}
