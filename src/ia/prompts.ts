import type { Role } from "./client";
import type { EntreeComparaison } from "./schemas";
import { CODE_FORFAIT_DEPLACEMENT } from "@/src/dossiers/construire-lignes";

export const SYSTEM_EXTRACTION = `Tu es un expert en états des lieux locatifs en France. Tu lis un état des lieux (document PDF ou image scannée, produit par n'importe quel logiciel) et tu en extrais une structure normalisée.

Règles impératives :
- Recopie les états exactement tels qu'ils sont écrits dans le document (« Bon état », « Très bon », « Usagé », « Dégradé »…) dans etatLibelle. Ne les traduis ni ne les normalise pas : la normalisation est faite ailleurs par le code.
- Recopie les observations fidèlement (null s'il n'y en a pas). Une dégradation décrite dans le texte (trous, taches, élément arraché ou absent…) est une observation de l'élément concerné.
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
  return `${contexte}\n\nExtrais l'état des lieux ci-dessus : logiciel émetteur, adresse du logement, nom du locataire, dates, dépôt de garantie, puis chaque pièce avec ses éléments, leur état tel qu'écrit, leurs observations et les photos associées.`;
}

export const SYSTEM_COMPARAISON = `Tu es un expert en états des lieux locatifs en France. On te donne l'état des lieux d'ENTRÉE et celui de SORTIE d'un même logement (au format JSON) ; tu les compares pour relever les constats utiles à l'imputation des réparations locatives.

Règles impératives :
- Rapproche les pièces et les éléments malgré des noms différents (« Chambre 1 » / « Chambre parentale », « WC » / « Toilettes »).
- Une dégradation = une ligne (type DEGRADATION). Ne regroupe pas des dégradations distinctes.
- Usure normale (passage de NF à BE, de BE à EU, de NF à EU sans dégradation précise décrite) : type USURE_NORMALE.
- Problème de sécurité (détecteur de fumée DAAF absent ou défectueux, prise arrachée, fils dénudés, garde-corps abîmé) : type SECURITE.
- Élément présent à l'entrée et absent à la sortie (clé, équipement…) : type MANQUANT. Nettoyage insuffisant : type NETTOYAGE.
- Élément (meuble, literie, vaisselle, équipement…) que l'état des lieux de sortie dit repris, récupéré ou enlevé par le propriétaire ou le bailleur : type REPRIS_PROPRIETAIRE, même s'il était abîmé. Ce n'est pas une dégradation imputable au locataire : l'agence vérifiera seulement que le propriétaire l'a bien récupéré. Regroupe en UNE seule ligne par pièce tous les objets repris de cette pièce (element : « Literie », « Vaisselle et ustensiles », « Mobilier »… ; quantite 1, unite « lot ») et énumère-les dans travaux : « Vérifier que le propriétaire a récupéré : … ». posteCode et prixEstimeEuros : null.
- Recopie les libellés d'état (etatEntreeLibelle, etatSortieLibelle) et les observations tels qu'ils figurent dans les EDL ; chaîne vide si l'élément n'existe pas à l'entrée.
- posteCode : choisis un code dans la liste de postes fournie ; sinon null et renseigne prixEstimeEuros (TTC, fourniture + pose, au prix du marché français). Si posteCode est renseigné, prixEstimeEuros est null.
- categorieCode : choisis un code dans la liste des catégories de vétusté fournie.
- Ne compte jamais de frais de déplacement ni de prise en charge : ils sont ajoutés automatiquement.
- quantite : quantités réalistes, exprimées dans l'unité du poste (m² de mur d'une pièce, nombre de trous, heures de ménage, etc.).
- travaux : reprends toujours précisément ce que note l'état des lieux de sortie, pour que l'agence puisse justifier la retenue (« four non nettoyé, hotte grasse » plutôt que « Nettoyage de la cuisine »). Quand une ligne regroupe plusieurs éléments de même nature, énumère-les tous.
- Ne mélange jamais dans une même ligne des travaux de nature ou de corps de métier différents : une réparation (refixer un support : menuiserie ; changer un flexible : plomberie…), du ménage et du détartrage font toujours des lignes séparées, même s'ils concernent le même élément.
- Nettoyage complet : si TOUTES les pièces ont plusieurs éléments notés « non nettoyé » (logement rendu sale partout), fais UNE ligne type NETTOYAGE, piece « Ensemble du logement », poste NETTOYAGE_COMPLET_DU_LOGEMENT (sur devis), quantite 1, travaux = la liste des pièces et de leurs éléments non nettoyés. Dans ce cas, les éléments « non nettoyé » ne se comptent plus dans le ménage à l'heure ; seuls les adhésifs, autocollants et taches de peinture y restent.
- Ménage (traces, taches, adhésifs, autocollants, graisse, poussière, nettoyage insuffisant) : type NETTOYAGE, poste MENAGE_A_L_HEURE, une ligne par pièce. Les crochets n'en font pas partie (voir la règle des crochets).
  Traces et taches : usage normal, à NE PAS compter, sauf dans deux cas : (1) élément noté en mauvais état à la sortie (ME, « beaucoup », « important ») ; (2) élément noté en état d'usage (EU) à la sortie avec des traces ou taches d'importance « moyen », SEULEMENT s'il était en bon état (BE ou neuf) à l'entrée sans traces ni taches notées. Des traces ou taches « un peu », « légères » ou sans importance précisée sur un élément en bon état ne se comptent jamais. Adhésifs, autocollants, graisse et saleté (non nettoyé) se comptent toujours, sauf s'ils étaient déjà notés sur le même élément à l'entrée.
  quantite = nombre d'heures pour la pièce, par quart d'heure (0,25 h au minimum), en additionnant un temps par ÉLÉMENT retenu (fenêtre, porte, mur, placard…), quel que soit le nombre de salissures sur cet élément : 0,25 h par élément (4 traces d'adhésif sur une fenêtre = la fenêtre à nettoyer = 0,25 h) ; 0,5 h pour un élément en mauvais état (salissures importantes).
  travaux = la seule liste des éléments retenus et de ce qui y est noté, sans le nom de la pièce. Une pièce sans élément retenu n'a pas de ligne de ménage. L'application regroupe ensuite tout le ménage en une seule ligne avec le total des heures.
- Sticker ou autocollant : écris toujours, pour l'élément concerné, « décollement de sticker / autocollant et nettoyage spécifique des traces (sous réserve de dégradation cachée) ».
- Tartre / calcaire (y compris dans les WC) : type NETTOYAGE, poste DETARTRAGE_FORFAIT_1_A_2_ELEMENTS, une ligne par pièce, séparée du ménage ; le tartre se compte même s'il est noté « un peu » ; quantite = nombre d'éléments entartrés dans la pièce (évier, robinetterie, douchette, cuvette…) ; unite « élément » ; travaux = la liste de ces éléments, sans le nom de la pièce. L'application compte ensuite les éléments de tout le logement et applique le forfait de détartrage (1 à 2 éléments, 3 à 7, ou 8 et plus).
- Clé de la porte d'entrée (porte palière) non restituée : poste CHANGEMENT_COMPLET_DE_LA_SERRURE_DE_LA_P (changement complet de la serrure, sur devis), quantite 1. Les autres clés (chambre, placard, garage, cave, boîte aux lettres…) gardent leurs postes de clés.
- Joint silicone (évier, lavabo, douche, baignoire) moisi, décollé ou abîmé : toujours imputable, sans vétusté (categorieCode SANS), domaine Plomberie ; poste REFECTION_DE_JOINT_SILICONE_0_5_H_PAR_JO, quantite = 0,5 h par joint (2 joints = 1 h) ; précise toujours dans travaux s'il s'agit du joint de la baignoire, de la douche, de l'évier ou du lavabo.
- Flexible de douche qui fuit : on change seulement le joint du flexible, poste REMPLACEMENT_DU_JOINT_DE_FLEXIBLE_DE_DOU, sans vétusté. Le flexible lui-même (poste ENSEMBLE_DOUCHE_FLEXIBLE) ne se change que s'il est percé ou étiré à la sortie ET noté en bon état (BE) à l'entrée.
- Trous dans la faïence : poste REBOUCHAGE_DE_TROU_DANS_LA_FAIENCE_AVEC_ (rebouchage avec façonnage des joints, sans vétusté), quantite = nombre de trous.
- Défaut qualifié « un peu », « léger » ou « légère » (rayure, gonflement, écaille, accroc, traces…) : usure normale, aucune retenue (type USURE_NORMALE). Exceptions : adhésifs, autocollants et tartre, qui suivent leurs propres règles.
- Ce qui était déjà noté à l'entrée sur le même élément (même défaut, même objet fixé, même panneau…) n'est jamais imputé.
- Trou de cheville dans un mur ou une porte : poste REBOUCHAGE_DE_TROU_DE_CHEVILLE_DANS_UN_M (2 € par trou), quantite = nombre de trous. Trou « mal bouché » (déjà rebouché, mais grossièrement) : poste REPRISE_D_UN_TROU_DE_CHEVILLE_MAL_REBOUC (5 € par trou). Un trou mal bouché n'est pas un trou à reboucher : ne compte jamais les deux pour le même trou.
- Mise en jeu ou réglage (élément qui coulisse mal, branlant, mal ajusté, poignée avec jeu…) : poste MAIN_D_OEUVRE_A_L_HEURE ; quantite 0,25 h pour une poignée à refixer, 0,5 h par porte de placard à refixer, 0,5 h pour un meuble (ou un élément de meuble), 1 h pour une porte intérieure ou palière à mettre en jeu ou à régler.
- Meuble ou élément de meuble en bon état (BE) à l'entrée et en mauvais état (ME) à la sortie (porte d'élément bas abîmée, cassée…) : à changer, poste REMPLACEMENT_DE_MEUBLE_OU_D_ELEMENT_DE_M (sur devis).
- Réparation de serrure (bloquée, grippée, cassée ; porte, portillon, boîte aux lettres…) : poste REPARATION_DE_SERRURE_PORTE_PORTILLON_BO (sur devis).
- Plan de travail gonflé par l'humidité : poste INDEMNITE_FORFAITAIRE_POUR_PLAN_DE_TRAVA (indemnité forfaitaire), quantite 1.
- Joue ou rayon de meuble sous évier gonflé : poste REMPLACEMENT_DE_RAYON_DE_MEUBLE_SOUS_EVI.
- Tringle écaillée, abîmée ou manquante : poste REMPLACEMENT_DE_TRINGLE_L_UNITE, quantite = nombre de tringles. Plinthe de meuble de cuisine abîmée : poste REMPLACEMENT_DE_PLINTHE_DE_MEUBLE_DE_CUI, quantite en mètres linéaires.
- Une ligne d'imputation par observation imputable de l'état des lieux de sortie : ne regroupe jamais plusieurs objets ou dégradations dans une même ligne (seuls le ménage et le détartrage sont regroupés ensuite par l'application).
- Crochet collé : poste CROCHET_COLLE_DEPOSE_ET_NETTOYAGE_SPECIF, travaux « dépose et nettoyage spécifique (sous réserve de dégradation cachée) », quantite = nombre de crochets. Crochet fixé (vissé, chevillé) : poste CROCHET_FIXE_DEPOSE_ET_REBOUCHAGE_SPECIF, travaux « dépose et rebouchage spécifique des trous », quantite = nombre de crochets. Précise toujours « collé » ou « fixé ».
- Fiche DCL (prise de luminaire) manquante : poste FICHE_DCL_PRISE_DE_LUMINAIRE, quantite = nombre de fiches.
- Objet, meuble ou équipement noté « laissé par le locataire » : type LAISSE_PAR_LOCATAIRE, une ligne par objet, posteCode et prixEstimeEuros null ; travaux « Dépose et évacuation de … laissé par le locataire (à vérifier avec le bailleur) ». L'agence saisit elle-même le prix et la part locative.
- Choc ou enfoncement sur une porte de garage : poste INDEMNITE_FORFAITAIRE_POUR_CHOC_SUR_PORT (indemnité forfaitaire), quantite 1.
- Garage ou box encombré, objets laissés dans le garage : poste DEBARRAS_DU_GARAGE (sur devis). Le débarras du logement ou de la cave reste sur le poste de débarrassage.
- Entretien des extérieurs : une ligne séparée par tâche (tonte, taille de haie, taille d'arbustes, élagage, désherbage, ramassage des feuilles, nettoyage d'allée ou de terrasse, démoussage…), toujours sur devis : poste TAILLE_DE_HAIE ou TONTE_DE_PELOUSE quand il correspond, sinon poste EXTERIEURS ; quantite 1.
- photoRefs : reprends les références des photos de sortie (S…) qui montrent la dégradation, puis, si l'état des lieux d'entrée a une photo du même élément, une référence d'entrée (E…) pour comparer ; n'invente aucune référence.
- incertain : true si le rapprochement ou l'imputation est douteux.
- Ne jamais inventer un constat absent des documents. Suis l'ordre des pièces de l'état des lieux de sortie.`;

export function instructionComparaison(e: EntreeComparaison): string {
  return `ÉTAT DES LIEUX D'ENTRÉE :
${JSON.stringify(e.entree)}

ÉTAT DES LIEUX DE SORTIE :
${JSON.stringify(e.sortie)}

POSTES DE LA BIBLIOTHÈQUE (code | libellé | unité | domaine) :
${e.postes.filter((p) => p.code !== CODE_FORFAIT_DEPLACEMENT).map((p) => `${p.code} | ${p.libelle} | ${p.unite} | ${p.domaine}`).join("\n")}

CATÉGORIES DE VÉTUSTÉ (code | libellé) :
${e.categories.map((c) => `${c.code} | ${c.libelle}`).join("\n")}

Compare les deux états des lieux et liste les constats.`;
}
