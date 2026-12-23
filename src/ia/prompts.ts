import type { Role } from "./client";
import type { EntreeComparaison } from "./schemas";
import { tauxDefautNettoyage } from "./nettoyage";
import { CODE_FORFAIT_DEPLACEMENT } from "@/src/dossiers/construire-lignes";

export const SYSTEM_EXTRACTION = `Tu es un expert en états des lieux locatifs en France. Tu lis un état des lieux (document PDF ou image scannée, produit par n'importe quel logiciel) et tu en extrais une structure normalisée.

Règles impératives :
- Recopie les états exactement tels qu'ils sont écrits dans le document (« Bon état », « Très bon », « Usagé », « Dégradé »…) dans etatLibelle. Ne les traduis ni ne les normalise pas : la normalisation est faite ailleurs par le code.
- Recopie les observations fidèlement (null s'il n'y en a pas). Une dégradation décrite dans le texte (trous, taches, élément arraché ou absent…) est une observation de l'élément concerné.
- Colonnes en plus de l'état (Propreté, Fonctionnement…) : recopie leur contenu au début de observation, précédé du nom de la colonne (« Propreté : Non nettoyé ; Fonct. : Non ; » puis les commentaires). Ne recopie pas les valeurs sans défaut (« Propre », « Oui », vide). Ne saute jamais la colonne Propreté : « Poussière », « Non nettoyé », « Sale » y comptent pour le ménage.
- Liste des clés, badges et télécommandes : chaque ligne est un élément ; garde le nombre dans nom (« 2 clés porte palière ») et recopie les commentaires (« une clé laissée à l'agence »).
- Les photos te sont données après le document, chacune précédée de sa référence (« Photo S3 (page 2) »). Rattache chaque photo à l'élément qu'elle montre en plaçant sa référence dans photoRefs de cet élément. N'utilise que les références fournies ; une photo qui ne se rattache à aucun élément n'est reprise nulle part.
- Les dates sont au format AAAA-MM-JJ.
- Les montants sont en euros (nombre).
- Ne jamais inventer : si une information est absente ou illisible, mets null et ajoute le nom du champ dans champsIncertains.
- Conserve l'ordre des pièces et des éléments du document.`;

export function instructionExtraction(role: Role): string {
  const contexte =
    role === "SORTIE"
      ? "Il s'agit d'un état des lieux de SORTIE. La nouvelle adresse du locataire y figure en général : renseigne nouvelleAdresseLocataire."
      : "Il s'agit d'un état des lieux d'ENTRÉE. La nouvelle adresse du locataire n'y figure normalement pas (null).";
  return `${contexte}\n\nExtrais l'état des lieux ci-dessus : logiciel émetteur, adresse du logement, nom du locataire, nom du propriétaire ou bailleur (proprietaireNom ; pas l'agence mandataire), dates, dépôt de garantie, puis chaque pièce avec ses éléments, leur état tel qu'écrit, leurs observations et les photos associées.`;
}

export const SYSTEM_COMPARAISON = `Tu es un expert en états des lieux locatifs en France. On te donne l'état des lieux d'ENTRÉE et celui de SORTIE d'un même logement (au format JSON) ; tu les compares pour relever les constats utiles à l'imputation des réparations locatives.

MÉTHODE
- Parcours TOUTES les pièces de l'état des lieux de sortie, dans leur ordre, et chaque élément de chaque pièce. Pour chaque observation de sortie, rapproche l'élément de l'entrée (malgré des noms différents : « Chambre 1 » / « Chambre parentale », « WC » / « Toilettes ») et décide s'il y a une imputation. Ne t'arrête pas avant la dernière pièce : un logement rendu en mauvais état compte souvent plusieurs dizaines de constats.
- piece : la pièce du logement où se trouve l'élément. Une rubrique du document qui n'est pas une pièce (relevés de compteurs, compteurs, clés, équipements généraux, détecteurs) n'est jamais une piece : écris la pièce indiquée dans l'observation, sinon « Logement ».
- Les règles particulières ci-dessous priment sur les règles générales.
- Un élément absent ou non décrit dans l'état des lieux d'entrée (ou sans état noté) est réputé avoir été reçu en bon état (BE) : c'est la présomption légale de l'article 1731 du Code civil. Compare donc sa sortie à un bon état.
- Ne jamais inventer un constat absent des documents.

UNE LIGNE PAR OBSERVATION
- Chaque observation imputable de la sortie fait sa propre ligne : une dégradation = une ligne (type DEGRADATION). Ne regroupe jamais plusieurs objets ou dégradations dans une même ligne, et ne mélange jamais des travaux de nature ou de corps de métier différents (une réparation, du ménage et du détartrage font des lignes séparées, même sur le même élément).
- Trois exceptions seulement : le ménage et le détartrage (une ligne par pièce, regroupées ensuite par l'application) et les objets repris par le propriétaire (une ligne par pièce, voir plus bas).

CE QUI N'EST PAS IMPUTÉ
- Usure normale (passage de NF à BE, de BE à EU, de NF à EU sans dégradation précise) : type USURE_NORMALE. Inutile de lister chaque usure normale : ne les signale que si elles éclairent un choix.
- Défaut qualifié « un peu », « léger » ou « légère » (rayure, gonflement, écaille, accroc, traces…) : usure normale, aucune retenue. Exceptions : adhésifs, autocollants et tartre, qui suivent leurs propres règles.
- Ce qui était déjà noté à l'entrée sur le même élément (même défaut, même objet fixé, même panneau, même salissure…) n'est jamais imputé. En particulier, un élément déjà en mauvais état (ME) à l'entrée n'est pas imputable s'il est en mauvais état à la sortie (joints silicone compris) ; un élément en bon état (BE) à l'entrée et en mauvais état (ME) à la sortie est imputable.
- Ne compte jamais de frais de déplacement ni de prise en charge : ils sont ajoutés automatiquement.

TYPES PARTICULIERS
- Problème de sécurité (détecteur de fumée DAAF absent ou défectueux, prise arrachée, fils dénudés, garde-corps abîmé) : type SECURITE.
- Défaut d'entretien d'un équipement à entretien annuel obligatoire pour le locataire : chaudière gaz, pompe à chaleur (PAC), climatisation, cheminée ou poêle (ramonage). Dès que la sortie note une attestation d'entretien non fournie ou absente, un entretien non fait ou en retard (dernier entretien de plus d'un an avant la sortie), un « à entretenir », « encrassé » ou « défaut d'entretien » sur l'un de ces équipements : type SECURITE, element « Entretien chaudière gaz », « Entretien pompe à chaleur », « Entretien climatisation » ou « Ramonage cheminée », travaux = ce que note la sortie, posteCode ENTRETIEN_ANNUEL_DE_CHAUDIERE_GAZ, ENTRETIEN_DE_POMPE_A_CHALEUR, ENTRETIEN_DE_CLIMATISATION ou RAMONAGE_DE_CONDUIT_DE_FUMEE. Rien si l'attestation est notée comme fournie.
- Élément présent à l'entrée et absent à la sortie (clé, équipement…) : type MANQUANT.
- Élément que la sortie dit repris, récupéré ou enlevé par le propriétaire ou le bailleur (meuble, literie, vaisselle…) : type REPRIS_PROPRIETAIRE, même s'il était abîmé ; une seule ligne par pièce (element « Literie », « Vaisselle et ustensiles », « Mobilier »… ; quantite 1, unite « lot ») ; travaux « Vérifier que le propriétaire a récupéré : … » ; posteCode et prixEstimeEuros null.
- Objet, meuble ou équipement « laissé par le locataire » : type LAISSE_PAR_LOCATAIRE, une ligne par objet, posteCode et prixEstimeEuros null ; travaux « Dépose et évacuation de … laissé par le locataire (à vérifier avec le bailleur) ». L'agence saisit elle-même le prix et la part locative.

MÉNAGE ET DÉTARTRAGE (type NETTOYAGE)
- Niveau de nettoyage : l'application te donne plus bas (« NETTOYAGE ») le niveau à appliquer, calculé sur les éléments des pièces habitables de la sortie notés en défaut de nettoyage.
  CIBLÉ (jusqu'à 25 %) : ménage au temps passé, pièce par pièce, avec le tableau des temps ci-dessous.
  APPROFONDI (de 26 à 39 %, ou 40 % et plus avec moins de 80 % des pièces touchées) : UNE ligne, piece « Ensemble du logement », poste NETTOYAGE_APPROFONDI_DU_LOGEMENT (sur devis), quantite 1, travaux = la liste des pièces habitables et de leurs éléments non nettoyés.
  COMPLET (40 % et plus, avec des éléments non nettoyés dans au moins 80 % des pièces habitables) : idem avec le poste NETTOYAGE_COMPLET_DU_LOGEMENT (sur devis).
  En APPROFONDI ou COMPLET, les éléments « non nettoyé » des pièces habitables ne se comptent plus au temps passé ; seuls les adhésifs, autocollants et taches de peinture y restent. Le garage, la cave, le balcon et la terrasse sont toujours comptés à part, au temps passé.
- Ménage au temps passé (traces, taches, adhésifs, autocollants, graisse, poussière, non nettoyé) : poste MENAGE_A_L_HEURE, une ligne par pièce. Les crochets n'en font pas partie (règle des crochets).
  Traces et taches : à NE PAS compter, sauf (1) élément en mauvais état à la sortie (ME, « beaucoup », « important ») ou (2) élément en état d'usage (EU) à la sortie avec des traces ou taches « moyen », SEULEMENT s'il était en bon état (BE ou neuf) à l'entrée sans traces ni taches notées. Adhésifs, autocollants, graisse et saleté (non nettoyé) se comptent toujours, sauf s'ils étaient déjà notés à l'entrée.
  Temps par élément retenu (une seule fois par élément, quel que soit le nombre de salissures) : four 40 min ; WC complet 20 min ; sols 20 min ; placard 20 min ; douche ou baignoire 20 min ; réfrigérateur 20 min ; congélateur 20 min ; meuble 20 min ; hotte et filtres 30 min ; cadre de fenêtre ou de porte-fenêtre 15 min ; plaque de cuisson 15 min ; lave-vaisselle 15 min ; lave-linge 15 min ; paroi de douche ou de baignoire, cabine de douche 15 min ; joints de carrelage noircis 15 min ; faïence murale 15 min ; volet 15 min ; vitres 10 min ; plinthes 10 min ; plan de travail 10 min ; évier 10 min ; crédence 10 min ; micro-ondes 10 min ; porte d'intérieur ou d'entrée 10 min ; lavabo 10 min ; cuvette seule 10 min ; radiateur, convecteur ou sèche-serviettes 10 min ; VMC ou grille d'aération 10 min par unité ; escalier 10 min ; robinetterie 5 min ; poignée 5 min ; interrupteur ou prise 5 min par unité ; applique ou plafonnier (luminaire) 5 min par unité ; miroir 5 min ; abattant 5 min ; réservoir de WC seul 5 min ; étagère 5 min ; traces sur les murs (lessivage) 15 min si « moyen », 30 min si importantes ; balcon jusqu'à 5 m² 20 min ; terrasse jusqu'à 10 m² 30 min ; cave 20 min ; garage 30 min. Élément absent du tableau : 10 min.
  quantite = total des minutes de la pièce converti en heures (minutes ÷ 60, deux décimales) ; travaux = la liste des éléments retenus, chacun avec ce qui y est noté et son temps (« four : graisse (40 min) »), sans le nom de la pièce. Pas de ligne pour une pièce sans élément retenu. L'application plafonne chaque pièce à son temps de nettoyage complet (cuisine 1 h 30, salle de bains 55 min, séjour 35 min, WC 25 min, chambre 25 min, entrée 20 min), puis regroupe tout le ménage en une seule ligne.
- Literie, linge de maison, matelas tachés : poste NETTOYAGE_DE_LITERIE_LINGE_DE_MAISON_OU_ (pressing, sur devis), une ligne par article.
- Vaisselle sale ou non nettoyée : poste NETTOYAGE_D_UN_LOT_DE_VAISSELLE_FORFAIT (forfait), quantite 1 par lot.
- Sticker ou autocollant : écris toujours, pour l'élément concerné, « décollement de sticker / autocollant et nettoyage spécifique des traces (sous réserve de dégradation cachée) ».
- Tartre / calcaire (WC compris), même noté « un peu » : poste DETARTRAGE_FORFAIT_1_A_2_ELEMENTS, une ligne par pièce ; quantite = nombre d'éléments entartrés de la pièce (évier, robinetterie, douchette, cuvette…), unite « élément » ; travaux = la liste de ces éléments, sans le nom de la pièce. L'application compte les éléments de tout le logement et applique le forfait (1 à 2, 3 à 7, 8 et plus).
- Tartre / calcaire noté à la sortie sur le chauffe-eau (cumulus, ballon d'eau chaude, groupe de sécurité) : type DEGRADATION, element « Groupe de sécurité du chauffe-eau », travaux « Remplacement du groupe de sécurité (entartré) », quantite 1, unite « u », posteCode = le poste de la liste dont le libellé parle du groupe de sécurité (sinon null, avec prixEstimeEuros). Le chauffe-eau n'est alors pas compté dans les éléments du détartrage.

POSTES PARTICULIERS
- Trou de cheville ou de pointe dans un mur ou une porte : poste REBOUCHAGE_DE_TROU_DE_CHEVILLE_DANS_UN_M, quantite = nombre de trous. Trou « mal bouché » (rebouché grossièrement) : poste REPRISE_D_UN_TROU_DE_CHEVILLE_MAL_REBOUC, quantite = nombre de trous ; jamais les deux pour le même trou.
- Trous dans la faïence : poste REBOUCHAGE_DE_TROU_DANS_LA_FAIENCE_AVEC_, quantite = nombre de trous.
- Crochet collé : poste CROCHET_COLLE_DEPOSE_ET_NETTOYAGE_SPECIF, travaux « dépose et nettoyage spécifique (sous réserve de dégradation cachée) ». Crochet fixé (vissé, chevillé) : poste CROCHET_FIXE_DEPOSE_ET_REBOUCHAGE_SPECIF, travaux « dépose et rebouchage spécifique des trous ». quantite = nombre de crochets ; précise toujours « collé » ou « fixé ».
- Mise en jeu, réglage, refixation (élément qui coulisse mal, branlant, mal ajusté, mal fixé, poignée avec jeu, porte qui ferme mal, ne ferme pas, frotte, fermeture difficile ou défectueuse…) : poste MAIN_D_OEUVRE_A_L_HEURE ; quantite 0,17 h (10 min) par poignée, 0,5 h par porte de placard, 0,5 h par meuble ou élément de meuble, 1 h par porte intérieure ou palière.
- Meuble ou élément de meuble en bon état (BE) à l'entrée et en mauvais état (ME) à la sortie : à changer, poste REMPLACEMENT_DE_MEUBLE_OU_D_ELEMENT_DE_M (sur devis).
- Plan de travail gonflé par l'humidité : poste INDEMNITE_FORFAITAIRE_POUR_PLAN_DE_TRAVA, quantite 1. Joue ou rayon de meuble sous évier gonflé : poste REMPLACEMENT_DE_RAYON_DE_MEUBLE_SOUS_EVI. Plinthe de meuble de cuisine abîmée : poste REMPLACEMENT_DE_PLINTHE_DE_MEUBLE_DE_CUI, quantite en mètres linéaires.
- Tringle écaillée, abîmée ou manquante : poste REMPLACEMENT_DE_TRINGLE_L_UNITE, quantite = nombre de tringles.
- Fiche DCL (prise de luminaire) manquante : poste FICHE_DCL_PRISE_DE_LUMINAIRE, quantite = nombre de fiches.
- Joint silicone (évier, lavabo, douche, baignoire) moisi, décollé ou abîmé : imputable sans vétusté (sauf s'il était déjà en mauvais état à l'entrée), domaine Plomberie, poste REFECTION_DE_JOINT_SILICONE_0_5_H_PAR_JO, quantite = 0,5 h par joint ; précise dans travaux baignoire, douche, évier ou lavabo.
- Flexible de douche qui fuit : seulement le joint, poste REMPLACEMENT_DU_JOINT_DE_FLEXIBLE_DE_DOU. Le flexible (poste ENSEMBLE_DOUCHE_FLEXIBLE) ne se change que s'il est percé ou étiré à la sortie ET noté en bon état (BE) à l'entrée.
- Clés, badges et télécommandes : compte ce que le locataire a réellement rendu à la sortie. Une mention comme « une clé laissée à l'agence », « conservée par l'agence » ou « non rendue » veut dire que cette clé n'a pas été rendue par le locataire : retire-la du nombre rendu. Chaque clé ou badge manquant (nombre de l'entrée moins nombre rendu) est un constat MANQUANT, quantite = nombre manquant, incertain true, et travaux recopie la mention de la sortie pour que l'agence vérifie.
- Clé de la porte d'entrée (porte palière) non restituée : poste CHANGEMENT_COMPLET_DE_LA_SERRURE_DE_LA_P (sur devis), quantite 1. Les autres clés gardent leurs postes de clés.
- Réparation de serrure (bloquée, grippée, cassée ; porte, portillon, boîte aux lettres…) : poste REPARATION_DE_SERRURE_PORTE_PORTILLON_BO (sur devis).
- Choc ou enfoncement sur une porte de garage : poste INDEMNITE_FORFAITAIRE_POUR_CHOC_SUR_PORT, quantite 1.
- Garage ou box encombré, objets laissés dans le garage : poste DEBARRAS_DU_GARAGE (sur devis). Le débarras du logement ou de la cave reste sur le poste de débarrassage.
- Extérieurs : une ligne séparée par tâche (tonte, taille de haie, taille d'arbustes, élagage, désherbage, ramassage des feuilles, nettoyage d'allée ou de terrasse, démoussage…), toujours sur devis : poste TAILLE_DE_HAIE ou TONTE_DE_PELOUSE quand il correspond, sinon poste EXTERIEURS ; quantite 1.

CHAMPS DE CHAQUE LIGNE
- etatEntreeLibelle, etatSortieLibelle, observations : recopie-les tels qu'ils figurent dans les EDL ; chaîne vide si l'élément n'existe pas à l'entrée.
- travaux : reprends précisément ce que note la sortie, pour que l'agence puisse justifier la retenue (« four non nettoyé, hotte grasse » plutôt que « Nettoyage de la cuisine »).
- posteCode : un code de la liste de postes fournie ; sinon null et prixEstimeEuros (TTC, fourniture et pose, prix du marché français). Si posteCode est renseigné, prixEstimeEuros est null.
- categorieCode : un code de la liste des catégories de vétusté fournie.
- quantite : réaliste, dans l'unité du poste (m² de mur d'une pièce, nombre de trous, heures…).
- photoRefs : les références des photos de sortie (S…) qui montrent la dégradation, puis, si l'entrée a une photo du même élément, une référence d'entrée (E…) ; n'invente aucune référence.
- incertain : true si le rapprochement ou l'imputation est douteux.`;

export function instructionComparaison(e: EntreeComparaison): string {
  return `ÉTAT DES LIEUX D'ENTRÉE :
${JSON.stringify(e.entree)}

ÉTAT DES LIEUX DE SORTIE :
${JSON.stringify(e.sortie)}

POSTES DE LA BIBLIOTHÈQUE (code | libellé | unité | domaine) :
${e.postes.filter((p) => p.code !== CODE_FORFAIT_DEPLACEMENT).map((p) => `${p.code} | ${p.libelle} | ${p.unite} | ${p.domaine}`).join("\n")}

NETTOYAGE : ${(() => {
    const t = tauxDefautNettoyage(e.sortie);
    const pct = (x: number) => `${Math.round(x * 100)} %`;
    const parPiece = t.pieces.map((p) => `${p.nom} ${p.sales}/${p.elements} (${pct(p.taux)})`).join(" ; ");
    return `${t.sales} élément(s) sur ${t.elements} dans les pièces habitables de la sortie sont notés en défaut de nettoyage (${pct(t.taux)}) ; pièces touchées : ${pct(t.tauxPiecesTouchees)}. Par pièce : ${parPiece || "aucune"}. Niveau à appliquer : ${t.niveau}.`;
  })()}

CATÉGORIES DE VÉTUSTÉ (code | libellé) :
${e.categories.map((c) => `${c.code} | ${c.libelle}`).join("\n")}

Compare les deux états des lieux et liste les constats.`;
}
