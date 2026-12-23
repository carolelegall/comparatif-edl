# Premier essai avec la vraie IA — 9 décembre 2026

Essai réel sur un couple entrée / sortie anonymisé fourni par l'administratrice (maison F6 meublée ; entrée PDF 58 pages, sortie PDF 37 pages ; logiciels différents). Analyse lancée par l'application elle-même (serveur `next start` + travailleur), modèle `claude-opus-5-5`, effort `medium`.

## Durée et coût

| Étape | Durée | Jetons entrée | Jetons sortie | Coût |
| --- | --- | --- | --- | --- |
| Lecture entrée | 4 min 32 | 124 770 | 25 643 | 1,01 $ |
| Lecture sortie | 3 min 13 | 90 082 | 28 509 | 0,93 $ |
| Comparaison | 3 min 28 | 52 631 | 19 120 | 0,59 $ |
| **Total** | **12 min 20** | 267 483 | 73 272 | **2,54 $ (≈ 2,20 €)** |

Tarifs : 4 $ / million de jetons en entrée, 20 $ / million en sortie. Aucun cache utilisé. Photos : 527 trouvées dans l'entrée et 216 dans la sortie, 90 conservées pour chacune.

## Résultat

56 lignes, 17 pièces ; 2 lignes « sur devis ». Total proposé : 13 911 € brut, 11 525,68 € net après vétusté. Dépôt de garantie non trouvé.

## Retour de l'administratrice

- « Pour un premier jet, c'est plutôt correct, hormis les montants. »
- **Montants trop chers** : la bibliothèque de prix est à ajuster (par l'administratrice).
- **Meubles « récupérés par le propriétaire »** (literie, lampe, console, table d'appoint, vaisselle : 7 076 € net) : non imputables au locataire. Elle souhaite **garder ces lignes**, car l'agence doit vérifier que le propriétaire les a bien récupérés.

## À améliorer

1. **Bibliothèque de prix** : à revoir (montants trop élevés). Sur les 13 911 € brut, seuls 1 601 € venaient de la bibliothèque (33 lignes). Les 12 310 € restants (21 lignes) sont des prix estimés par l'IA, faute de poste : jardin (taille des 12 arbustes à 12 × 180 € = 2 160 €), literie, mobilier, vaisselle, poubelles, chaudière… Il faut donc à la fois ajouter ces postes et corriger les prix. Un tableur à remplir a été remis à l'administratrice : 68 postes à corriger, plus 16 postes proposés à l'ajout.
2. **Objets repris par le propriétaire** : garder la ligne, la marquer « à vérifier », et la mettre à 0 % pour le locataire par défaut au lieu d'imputer le montant.
3. **États de sortie** : presque tous lus comme « Non constaté » ; les codes d'état du logiciel de sortie ne sont pas reconnus. Les états d'entrée, eux, sont lus (« Neuf »…).
4. **Dépôt de garantie** non trouvé : à vérifier s'il figure dans les documents.
5. **Durée annoncée** à l'écran (« une à deux minutes ») : il en faut une douzaine pour ce volume.

## Corrections faites le 9 décembre (en attendant la nouvelle bibliothèque de prix)

1. **États** : « Bon », « Mauvais », « D'usage », « État neuf », « Très mauvais », « Passable », « Usée » sont maintenant reconnus. Sur l'essai, tous les états écrits sont reconnus, à l'entrée comme à la sortie. Seuls restent « non constaté » les éléments sans état écrit (30 à l'entrée, 12 à la sortie). Conséquence : la vétusté utilise désormais le vrai état d'entrée (« D'usage » ou « Mauvais » réduisent la part du locataire).
2. **Objets repris par le propriétaire** : nouveau type de constat `REPRIS_PROPRIETAIRE`. L'IA fait une ligne par pièce (« Literie », « Vaisselle et ustensiles », « Mobilier »), à 0 €, 0 % locataire figé (pas recalculé si les dates changent) et marquée « à vérifier ». Le texte des travaux énumère les objets à contrôler.
3. **Dépôt de garantie** : il ne figure dans aucun des deux documents ; l'IA avait raison de ne pas le trouver. Il reste à saisir à la main.
4. **Durée annoncée** : « 5 à 15 minutes selon la taille des documents ».

Vérification : seule la comparaison a été relancée sur les deux lectures de l'essai (2 appels, environ 1,30 $ au total). Résultat : 54 lignes, dont 6 « repris par le propriétaire » à 0 € et 2 « sur devis ». Total net : environ 4 096 € (contre 11 526 €). Il reste les prix trop élevés, à commencer par les 12 arbustes à 2 160 €, en attente de la bibliothèque corrigée.

## Règles de prix données par l'administratrice (9 décembre)

- **Extérieurs : sur devis.** Nouveau poste `EXTERIEURS` (jardin, arbustes, haies, arbres, tonte, feuilles, allées, terrasse), sur devis par défaut. L'IA doit l'utiliser pour tout constat d'entretien extérieur au lieu d'estimer un prix.
- **Ménage : 55 €/h.** Les 6 postes de nettoyage passent à l'heure (unité « h », 55 €). L'IA estime le nombre d'heures, par demi-heure. L'agence peut toujours passer une ligne sur devis (menu de la ligne, « Passer sur devis », déjà disponible).
- **Seed** : un poste encore « à valider » en base prend désormais le prix du fichier `postes.json` au re-seed. Un prix déjà validé (aValider = false) n'est jamais écrasé. C'est ce qui permettra d'intégrer le tableur de prix de l'administratrice.
- **Détail des constats** : l'intitulé des travaux doit toujours reprendre précisément ce que note l'état des lieux (par exemple la liste des éléments non nettoyés), pour justifier la retenue.
- **Pas de nouvel appel à l'IA** avant que la bibliothèque de prix soit définitive (demande de l'administratrice, pour préserver ses crédits). Le travailleur d'analyse est arrêté.

## Nouvelle bibliothèque de prix (9 décembre)

- **Base** : la grille de réparations locatives de l'administratrice (prix TTC, mise à jour 2013, corrections manuscrites : rebouchage de trou à 9 €, main-d'œuvre 55 €/h, prise en charge et déplacement 55 €). 97 postes répartis en électricité, menuiserie/serrurerie, sols, plomberie, extérieurs, divers, vitrerie et nettoyage, dont les forfaits de nettoyage complet T1 à T6.
- **Anciens postes que la grille ne couvre pas** (peinture, papier peint, carrelage, portes, robinets, clés, badges…) : 46 postes conservés, **sur devis par défaut**, pour que l'IA n'invente pas de prix. 22 anciens postes, remplacés par ceux de la grille, sont retirés.
- **Extérieurs** : sur devis par défaut (règle donnée plus tôt) ; le prix de la grille reste en mémoire.
- **Catégories de vétusté** : la grille est « sans vétusté » (prix bruts). Les catégories ont été proposées par Claude et restent à valider par l'administratrice.
- **Forfait prise en charge et déplacement (55 €)** : ajouté automatiquement par le code, jamais par l'IA. Un forfait par corps de métier qui a au moins une ligne chiffrée hors devis (électricité, plomberie, nettoyage), dans une rubrique « Frais d'intervention ». S'il y en a plusieurs, ils sont « à vérifier » : l'agence n'en garde qu'un si elle le souhaite (Supprimer). Corps de métier concernés : la liste `CORPS_AVEC_FORFAIT` dans `construire-lignes.ts`.
- **Seed** : le fichier `postes.json` fait foi ; un poste qui n'y figure plus est retiré de la base.
- Toujours **aucun nouvel appel à l'IA** : la vérification réelle se fera en une seule fois, quand la bibliothèque sera définitive.

## Précisions de l'administratrice (9 décembre, suite)

- La rubrique des forfaits s'appelle **« Prise en charge et déplacement »**.
- Corps de métier qui donnent lieu à un forfait : **nettoyage, électricité, plomberie, serrurerie, menuiserie**. Dans la bibliothèque, la grille « Menuiserie / serrurerie » est séparée en deux domaines : Serrurerie (8 postes : canons, gâche, judas, verrou, rive bloc, serrures de boîte aux lettres et de cave) et Menuiserie.
- S'il y a plusieurs corps de métier, une **ligne commune « Prise en charge et déplacement »** (sans mention « forfait global ») s'ajoute aux forfaits par corps de métier. Toutes ces lignes sont « à vérifier » : l'agence garde soit la ligne commune, soit les forfaits par corps de métier, et supprime les autres.
- **Deux administrateurs** géreront la bibliothèque. C'est déjà prévu par la conception (§ Administrateurs : administratrice principale et administrateurs ajoutés, mêmes droits sauf la gestion des administrateurs ; les modifications de la bibliothèque ne sont pas tracées au nom de leur auteur, à la demande de l'administratrice). L'écran de gestion de la bibliothèque n'existe pas encore ; en attendant, les modifications passent par le tableur.

## Deuxième essai réel (9 décembre, 17 h 43) : autre logiciel, documents simples

Entrée : 3 pages scannées (formulaire papier rempli à la main, 2011), déposées comme 3 fichiers. Sortie : 10 pages, logiciel différent (2026). Durée : 7 min 11. Coût : 99 842 jetons en entrée et 39 849 en sortie, soit 1,20 $ (≈ 1,05 €). Les 3 pages d'entrée sont lues séparément (3 appels courts).

Résultat : 45 lignes. L'occupation dure 15 ans, donc la vétusté est totale (0 %) sur la plupart des revêtements et équipements. L'écriture manuscrite est lue ; les passages peu lisibles sont signalés dans les champs à vérifier. Total net : 1 006,80 €, dont 5 forfaits de prise en charge et déplacement (275 €) ; 15 lignes sur devis sans montant.

Constats :
- **Forfaits** : ils étaient ajoutés même pour un corps de métier dont toutes les lignes sont à 0 % après vétusté (plomberie, électricité). Corrigé : un forfait n'est ajouté que si le locataire doit réellement quelque chose à ce corps de métier.
- **Petits postes passés « sur devis »** : clés non restituées, ampoules, etc. Ce sont d'anciens postes non couverts par la grille. Un prix fixe serait plus logique (question posée à l'administratrice).

## Retour de l'administratrice sur le 2e essai, et corrections (9 décembre, soir)

- **Petits postes à prix fixe** (validés) : clé 15 €, clé sécurisée 60 €, badge 35 €, télécommande 50 €, clé de boîte aux lettres 10 €, ampoule 8 €. Ils ne sont plus sur devis.
- **Postes mélangés** dans une même ligne (support de placard à refixer + traces ; tartre + ménage) : nouvelle règle pour l'IA. Les travaux de nature ou de corps de métier différents ne sont jamais mélangés dans une ligne (réparation, ménage et détartrage séparés).
- **Ménage** : une seule ligne « Ménage de l'ensemble du logement » (rubrique « Ménage »), avec le total d'heures à 55 €/h et le détail pièce par pièce. L'IA propose une ligne par pièce (poste `MENAGE_A_L_HEURE`), et le code les regroupe.
- **Détartrage** : même principe, dans une rubrique « Détartrage » (nouveau poste `DETARTRAGE_A_L_HEURE`, 55 €/h).
- **Choc sur porte de garage** : indemnité forfaitaire de 50 € (nouveau poste, sans vétusté).
- **Débarras du garage** : sur devis (nouveau poste). Le débarrassage du logement et de la cave garde son prix.
- Bibliothèque : 146 postes. Non vérifié avec la vraie IA (pas de nouvel appel, à la demande de l'administratrice).

## Détartrage et temps de ménage (9 décembre, soir, suite)

- **Détartrage au forfait** selon le nombre total d'éléments entartrés dans le logement : 1 à 2 éléments, 20 € ; 3 éléments et plus, 40 €. Deux postes de bibliothèque (`DETARTRAGE_FORFAIT_1_A_2_ELEMENTS`, `DETARTRAGE_FORFAIT_3_ELEMENTS_ET_PLUS`). L'IA compte les éléments par pièce ; le code fait le total et choisit le forfait. Un seul élément : 20 € aussi (confirmé). Le poste « Détartrage WC » de la grille n'est plus proposé par les règles : tout le tartre passe par le forfait.
- **Temps de ménage de référence**, au quart d'heure et **par élément concerné** (fenêtre, porte, mur, placard…), quel que soit le nombre de salissures sur cet élément : adhésifs 0,25 h (4 crochets adhésifs sur une fenêtre = la fenêtre à nettoyer = 0,25 h) ; traces 0,25 h à 0,5 h selon leur importance ; taches 0,25 h.

## Vérification des nouvelles règles sur le 2e dossier (comparaison seule, 9 décembre, soir)

Coût : 24 169 jetons en entrée et 15 614 en sortie, soit 0,41 $ (≈ 0,36 €) ; 2 min 49.

- Une ligne par nature de travail : refixations (main-d'œuvre), ménage et détartrage sont bien séparés.
- **Ménage** : une ligne, 6,25 h, soit 343,75 €, avec le détail par pièce et par élément.
- **Détartrage** : 4 éléments, forfait de 40 €.
- **Porte de garage** : indemnité de 50 €. **Débarras du garage** : sur devis. **Clé sécurisée** : 60 €.
- 33 lignes, dont 8 sur devis. Total net : 863,88 € avec 4 forfaits de déplacement ; 698,88 € si l'agence ne garde que la ligne commune.
- Points soumis à l'administratrice : les refixations sont chiffrées en main-d'œuvre (0,25 à 0,5 h à 55 €/h) sans vétusté ; 24 € d'ampoules déclenchent un forfait électricité de 55 € ; la clé de garage et les clés des chambres, relevées au 1er passage, n'apparaissent plus (lecture incertaine du nombre de clés sur l'entrée manuscrite).

## Retour sur la vérification (9 décembre, soir)

- **Clé de la porte d'entrée non restituée** : cas à part. Changement complet de la serrure, sur devis (nouveau poste, serrurerie). Les autres clés gardent leur prix (libellés précisés : « hors porte d'entrée »).
- **Joints silicone** et **flexible de douche qui fuit** : toujours imputables, sans vétusté (postes passés en catégorie SANS ; la catégorie L5 ne concerne plus que l'abattant WC).
- **Trous dans la faïence** : rebouchage avec façonnage des joints, 10 € par trou, sans vétusté (nouveau poste).
- **Ménage** : l'administratrice compte 1,25 h (5 éléments × 0,25 h) là où l'IA a compté 6,25 h. Règle précisée : des traces ou taches « un peu » ne se comptent pas (usage normal). On compte seulement (1) un élément en mauvais état à la sortie (« beaucoup », « important ») ; (2) un élément en état d'usage à la sortie avec des traces d'importance « moyen », seulement s'il était en bon état à l'entrée sans traces notées. Adhésifs, autocollants, graisse et saleté se comptent toujours, sauf s'ils étaient déjà notés à l'entrée (confirmé). 0,25 h par élément retenu, 0,5 h si l'élément est en mauvais état.
- Bibliothèque : 149 postes. Pas de nouvel appel à l'IA.

## Vérification finale des règles du jour sur le 2e dossier (comparaison seule)

Coût : 24 937 jetons en entrée et 12 060 en sortie, soit 0,34 $ (≈ 0,30 €) ; 2 min 10.

- **Ménage** : 1,5 h (82,50 €), 6 éléments : autocollant de la boîte aux lettres ; adhésifs sur la fenêtre et la porte-fenêtre ; graisses brûlées sur la plaque ; crochets adhésifs sur les fenêtres des deux chambres. Les traces « un peu » ne sont plus comptées. L'administratrice attendait environ 1,25 h.
- **Détartrage** : 4 éléments, 40 €. **Serrure de porte d'entrée** : sur devis. **Joints silicone** et **flexible** : 100 % (sans vétusté). **Faïence** : 4 trous × 10 € = 40 €.
- Autres clés : clé de garage 15 €, clés des chambres 2 × 15 €.
- Total net : 848,56 € avec 5 lignes de prise en charge et déplacement ; 628,56 € avec la seule ligne commune ; plus 5 lignes sur devis.
- À voir : les carreaux de faïence décollés ou cassés sont estimés par l'IA (270 € et 80 €) au lieu d'être sur devis ; les ampoules déclenchent un forfait électricité.

## Joints et flexible (9 décembre, fin de journée)

- **Flexible qui fuit** : on remplace seulement le joint du flexible, 4 € (nouveau poste, sans vétusté). Le flexible n'est changé que s'il est percé ou étiré à la sortie et noté en bon état à l'entrée.
- **Joint silicone** : 0,5 h par joint à 55 €/h, en plomberie, sans vétusté (le poste « Joint sanitaire » de la grille, à 32,86 €, est remplacé).
- Faïence (carreaux décollés ou cassés estimés par l'IA) et forfait électricité déclenché par les ampoules : laissés tels quels (« pour le reste c'est parfait »).
- Bibliothèque : 150 postes.
- **Prix arrondis à l'euro le plus proche** dans toute la bibliothèque (demande de l'administratrice) : 46,81 € → 47 € ; 27,67 € → 28 € ; 130,17 € → 130 €… Les prix déjà en base ont été mis à jour directement, car le seed n'écrase jamais un prix validé.
- Seuls les prix de la bibliothèque sont arrondis à l'euro ; les montants calculés (après vétusté, quantités, totaux) restent au centime près (confirmé par l'administratrice).

## Troisième essai réel (9 décembre, 19 h) : maison, 5 ans d'occupation

Entrée de 10 pages, sortie de 34 pages (176 photos, 90 conservées). Durée : 7 min 24. Coût : 187 804 jetons en entrée et 37 237 en sortie, soit 1,50 $ (≈ 1,30 €).

Résultat : 30 lignes, dont 8 sur devis. Total net : 1 098,94 € avec 4 lignes de prise en charge et déplacement ; 933,94 € avec la seule ligne commune. Vétusté partielle bien appliquée (peinture à 14,29 % sur un élément en bon état à l'entrée, 0 % sur un élément en état d'usage ; menuiseries extérieures à 76 %).

Règles du jour vérifiées : ménage 1,25 h (5 éléments, uniquement adhésifs et autocollants) ; détartrage 1 élément, 20 € ; ménage, menuiserie et serrurerie séparés.

Points soumis à l'administratrice :
- Supports de tringle et supports métalliques fixés au mur (4 par pièce dans plusieurs pièces) : seulement cités dans le ménage, non chiffrés (dépose, rebouchage ?).
- Prix estimés par l'IA, faute de poste : impact sur la porte palière PVC (90 €), serrure du portillon (90 €), joue du meuble sous évier (120 €), chant du plan de travail (150 €), façade d'élément bas (130 €).
- Étagères de placard manquantes : 5 × 65 € = 325 €, sans vétusté.

## Retour de l'administratrice sur le 3e essai (9 décembre, soir)

- **« Un peu » / léger** : aucune retenue (usure normale), quel que soit le défaut. Exemple : la lame de parquet « un peu » gonflée. Exceptions : adhésifs, autocollants et tartre, qui suivent leurs propres règles.
- **Déjà présent à l'entrée** : jamais imputé (exemple : les panneaux fixés au portillon et à la façade).
- **Trous de cheville** : rebouchage 2 € par trou (mur ou porte) ; trou mal bouché, à reprendre, 5 € par trou ; jamais les deux pour le même trou. Exemple de la porte du WC 2 : 2 autocollants (ménage) et un trou mal bouché (5 €). Sans vétusté.
- **Mise en jeu ou réglage** : 0,5 h pour un meuble, 1 h pour une porte intérieure ou palière (main-d'œuvre, 55 €/h).
- **Meuble en bon état à l'entrée et en mauvais état à la sortie** : à changer, sur devis (porte d'élément bas abîmée).
- **Réparation de serrure** : sur devis (serrure du portillon).
- **Plan de travail gonflé par l'humidité** : indemnité forfaitaire de 40 €.
- **Joue de meuble sous évier gonflée** : remplacement du rayon, 30 €.
- **Tringle écaillée** : 15 € l'unité. **Plinthe de meuble de cuisine** : 15 €/ml.
- Nouveau test automatique : chaque poste cité dans les consignes de l'IA doit exister dans la bibliothèque.
- Bibliothèque : 156 postes.
- **Prise en charge et déplacement** (confirmé) : un forfait par corps de métier dès qu'il y a une imputation, plus la possibilité d'une seule ligne commune au même tarif. C'est le fonctionnement actuel.
- **Rebouchages à 2 € et 5 €** : sans vétusté (confirmé).
- **Sticker ou autocollant** : mention obligatoire dans les travaux, « décollement de sticker / autocollant et nettoyage spécifique des traces (sous réserve de dégradation cachée) ».
- **Présentation** demandée : une ligne par dégradation, pièce par pièce, avec le constat d'entrée, le constat de sortie en dessous, la photo de la dégradation, les travaux, l'unité, le prix unitaire, la vétusté et le prix TTC. Le PDF actuel du 3e dossier a été remis à l'administratrice pour comparaison (photos placées sous la ligne, et non dans une colonne).
- La colonne « Part locataire % » est conservée dans le PDF (confirmé).
- **Photos du PDF** : elles restent sous la ligne (meilleure lisibilité, recommandation acceptée). Quand une ligne a une photo d'entrée et une de sortie, elles sont imprimées côte à côte, l'entrée à gauche et la sortie à droite. L'IA rattache désormais aussi à chaque dégradation une photo d'entrée du même élément, quand l'état des lieux d'entrée en contient une.

## Fichiers en double et versions d'une même page (9 décembre, soir)

Cas rencontré au 4e essai : l'entrée existait en 8 fichiers, soit 4 pages, chacune en version manuscrite (« S_ ») et en version tapée (« O_ »). Une partie des fichiers avait aussi été envoyée deux fois. Pour l'essai, seules les 4 pages tapées ont été déposées.

À la demande de l'administratrice (cas rares), l'application fait maintenant le tri elle-même :
- **Fichier déposé deux fois à l'identique** (même contenu) : lu une seule fois, sans appel à l'IA en plus. L'agence voit un avertissement.
- **Deux versions d'une même page** : après lecture, deux fichiers qui décrivent presque les mêmes pièces et les mêmes éléments sont reconnus comme la même page. Seule la lecture la plus complète est gardée (états et observations renseignés, peu de champs incertains), et l'agence voit un avertissement. Des pages différentes ne sont jamais écartées. Limite : les deux versions sont quand même lues, donc payées.

## Quatrième essai réel (9 décembre, 20 h 26) : villa, 15 ans, entrée tapée en 4 pages

Entrée : 4 pages tapées (version « O_ »), sans photos. Sortie : 18 pages (136 photos, 90 conservées). Durée : 11 min 51. Coût : 161 671 jetons en entrée et 62 172 en sortie, soit 1,89 $ (≈ 1,65 €).

Résultat : 68 lignes, dont 26 sur devis. Total net : 1 845,86 € avec 5 lignes de prise en charge et déplacement ; 1 625,86 € avec la seule ligne commune.

Règles vérifiées : extérieurs sur devis ; trous de cheville et de pointe à 2 €, trous mal bouchés à 5 € ; faïence 10 € ; joint silicone 0,5 h ; joint de flexible 4 € ; refixations de poignée de porte 1 h ; tringle 15 € ; rayon de meuble sous évier 30 € ; détartrage au forfait.

Points soumis à l'administratrice :
- **Ménage : 14 h (770 €)**. Le logement est rendu très sale (« non nettoyé » partout, taches de peinture sur les prises, les éclairages et les VMC). Le temps compté est-il réaliste, ou faut-il un plafond, ou un forfait « nettoyage complet T… » au-delà d'un certain nombre d'heures ?
- **Détartrage** : 11 éléments, dont plusieurs « tartre un peu ». La règle « un peu = aucune retenue » doit-elle aussi s'appliquer au tartre ?
- **Peintures « mal peint »** (le locataire a repeint) : sur devis mais à 0 % après 15 ans de vétusté. Faut-il garder ces lignes pour information, ou ne pas les créer ?

## Retour de l'administratrice sur le 4e essai (9 décembre, soir)

- **Nettoyage complet du logement** : sur devis (un seul poste, qui remplace les forfaits T1 à T6 de la grille). Il s'applique dès que toutes les pièces ont plusieurs éléments non nettoyés. Les éléments « non nettoyé » ne sont alors plus comptés en ménage à l'heure ; seuls restent les adhésifs, autocollants et taches de peinture.
- **Tartre** : la règle « un peu » ne s'applique pas, le tartre se compte toujours. Forfaits : 1 à 2 éléments, 20 € ; 3 à 7, 40 € ; 8 et plus, 60 €.
- **Refixation de poignée** : 0,25 h. **Porte de placard à refixer** : 0,5 h par porte.
- **Joint silicone** : toujours préciser baignoire, douche, évier ou lavabo.
- **Crochets** : collé, « dépose et nettoyage spécifique (sous réserve de dégradation cachée) », 8 € l'unité ; fixé, « dépose et rebouchage spécifique des trous », 12 € l'unité. Ils ne passent plus par le ménage.
- **Extérieurs** : une ligne séparée par tâche (tonte, taille, élagage, désherbage, nettoyage…), toujours sur devis.
- **Une ligne d'imputation par observation** de l'état des lieux de sortie : jamais de regroupement (sauf le ménage et le détartrage, regroupés à la demande de l'administratrice).
- **Fiche DCL** : 2 € l'unité.
- **« Laissé par le locataire »** : une ligne par objet, à vérifier, sans vétusté ; prix, unité et part locative laissés à l'agence (nouveau type de constat `LAISSE_PAR_LOCATAIRE`).
- Bibliothèque : 155 postes. Le test de cohérence entre consignes et bibliothèque reconnaît aussi les types de constat.

## Relance du 4e dossier : deux échecs, puis relecture des consignes (9 décembre, fin de soirée)

- **Échec 1** : réponse coupée (« Unterminated string »). La limite de 32 000 jetons inclut la réflexion de l'IA ; la comparaison de ce dossier (250 éléments à la sortie) la dépassait. Limite portée à 64 000 jetons.
- **Échec 2** : une seule ligne rendue (usure normale de la boîte aux lettres) au lieu d'une soixantaine. Cause non établie. Le journal indique désormais la raison de fin de chaque réponse (`fin=`).
- Coût des deux échecs : environ 1,15 $ (≈ 1 €). Pas de nouvel essai, à la demande de l'administratrice : on relit d'abord les consignes, sans coût.
- **Relecture et réécriture des consignes de comparaison**, avec les mêmes règles, classées en sections (Méthode, Une ligne par observation, Ce qui n'est pas imputé, Types particuliers, Ménage et détartrage, Postes particuliers, Champs). Problèmes corrigés :
  - Aucune consigne n'exigeait de parcourir **toutes** les pièces et tous les éléments : ajoutée, avec un rappel qu'un logement rendu en mauvais état compte souvent plusieurs dizaines de constats.
  - **Contradiction** : « ne regroupe jamais » contre « une ligne par pièce pour les objets repris par le propriétaire ». Les trois exceptions sont maintenant listées (ménage, détartrage, objets repris).
  - **Ambiguïté** entre règles générales et règles particulières (par exemple « meuble en mauvais état, sur devis » contre « plan de travail gonflé, 40 € ») : les règles particulières priment, désormais écrit.
  - La règle « une ligne par observation » figurait deux fois avec des formulations différentes : fusionnée.
  - L'IA devait lister chaque usure normale, ce qui allonge et renchérit la réponse : elle ne les signale plus que si elles éclairent un choix.
  - La règle de refixation couvre aussi « mal fixé », et le rebouchage les trous de pointe, comme dans les essais précédents.

## Relance de la villa avec les consignes réécrites : réussie

Coût : 35 934 jetons en entrée et 31 861 en sortie, soit 0,78 $ (≈ 0,68 €) ; 5 min 39 ; fin normale (`end_turn`).

82 lignes, dont 27 sur devis et 4 « laissé par le locataire » à compléter. Total net : 1 665,75 € avec 5 lignes de prise en charge et déplacement ; 1 445,75 € avec la seule ligne commune.

Règles du jour vérifiées : crochets collés (8 €) ou fixés (12 €) précisés ; fiches DCL à 2 € ; poignées à 0,25 h ; extérieurs une ligne par tâche, sur devis ; objets laissés par le locataire, une ligne par objet, à compléter ; détartrage de 12 éléments, 60 € ; joints précisés (évier, lavabo, baignoire, douche) ; une ligne par observation.

Points soumis à l'administratrice :
- **Ménage 13 h (715 €)** : le nettoyage complet ne s'est pas appliqué, car le garage et l'entrée n'ont pas plusieurs éléments « non nettoyé » (règle « toutes les pièces » appliquée à la lettre).
- **Joints silicone déjà moisis ou en mauvais état à l'entrée** (baignoire, douche) : imputés, car « toujours imputables », alors que « déjà noté à l'entrée = pas imputé ». Quelle règle l'emporte ?

## État d'entrée et nettoyage complet (9 décembre, nuit)

- **Règle générale** : un élément en bon état à l'entrée et en mauvais état à la sortie est imputable. Un élément déjà en mauvais état à l'entrée et en mauvais état à la sortie ne l'est pas, joints silicone compris.
- **Nettoyage complet** : il ne concerne que les pièces habitables ; le garage, la cave et les extérieurs sont toujours comptés à part, en ménage à l'heure. Il se déclenche quand au moins **40 %** des éléments des pièces habitables de la sortie sont notés en défaut de nettoyage (« non nettoyé », « sale », « encrassé »…). C'est l'**application** qui compte (`src/ia/nettoyage.ts`), pas l'IA : elle donne à l'IA le résultat et la décision. Taux mesurés sur les essais : 1er dossier 0,5 % ; 2e 0 % ; villa 14 % (28 éléments sur 202), donc ménage à l'heure pour la villa.

## Ménage : tableau des temps et paliers (9 décembre, nuit)

Règles de l'administratrice, toutes intégrées :
- **Tableau des temps par élément** (four 40 min, WC complet 20 min, sols 20 min… étagère 5 min ; élément absent du tableau : 10 min). L'IA retient chaque élément une seule fois et additionne les temps de la pièce.
- **Temps maximum par pièce** (cuisine 1 h 30, salle de bains 55 min, séjour 35 min, WC 25 min, chambre 25 min, entrée 20 min) : au-delà, c'est le « nettoyage de la pièce » qui est facturé. L'application plafonne (une pièce double comme « cuisine + séjour » additionne ses parties).
- **Paliers**, calculés par l'application sur les éléments des pièces habitables, avec un pourcentage par pièce transmis à l'IA :
  - jusqu'à 25 % : nettoyage ciblé, au temps passé ;
  - de 26 à 39 % : nettoyage approfondi, sur devis (nouveau poste) ;
  - 40 % et plus, avec des éléments non nettoyés dans au moins 80 % des pièces habitables : nettoyage complet, sur devis ;
  - 40 % et plus, mais moins de 80 % des pièces touchées : nettoyage approfondi.
  Le garage, la cave, le balcon et la terrasse sont toujours comptés à part (garage 30 min, cave 20 min, balcon 20 min, terrasse 30 min).
- **Literie, linge de maison, matelas tachés** : pressing, sur devis (nouveau poste). **Lot de vaisselle** : forfait de 50 € (nouveau poste).
- Durées affichées en heures et minutes (« 1 h 05 ») ; montants au centime (minutes exactes × 55 €/h).
- Essais passés : les trois dossiers relèvent du nettoyage ciblé (villa : 14 % des éléments, 90 % des pièces touchées).
- Bibliothèque : 158 postes.

## Relance de la villa avec le tableau des temps

Coût : 37 573 jetons en entrée et 29 626 en sortie, soit 0,74 $ (≈ 0,65 €) ; 3 min 37 ; fin normale.

- **Ménage : 6 h (329,82 €)** au lieu de 13 h (715 €). Cinq pièces sont ramenées à leur temps maximum : cuisine + séjour 2 h 05, salle de bains 55 min, WC 25 min, chambres 25 min. Détail par élément avec ses minutes (exemple : 13 prises non nettoyées, 65 min).
- Détartrage : 12 éléments, 60 €. 75 lignes, dont 27 sur devis et 4 à compléter. Total net : 1 151,18 € avec 5 lignes de prise en charge et déplacement ; 931,18 € avec la seule ligne commune.
- Les joints silicone de la baignoire et de la douche, déjà en mauvais état à l'entrée, ne sont plus imputés. Les joints de l'évier (« usé » à la sortie) et du lavabo (non décrit à l'entrée, « décollé » à la sortie) ne le sont pas non plus : question posée à l'administratrice.
- Affichage corrigé : la durée de la pièce apparaît une seule fois, juste après son nom (« Garage (15 min) : … »).
- **Élément non décrit à l'entrée** : réputé reçu en bon état (présomption légale, article 1731 du Code civil). Consigne ajoutée pour l'IA. Le calcul de vétusté traitait déjà un état d'entrée « non constaté » comme un bon état.
- Sur chaque ligne dont l'élément n'est pas décrit à l'entrée, la case du constat d'entrée indique « bon état » avec la mention « Élément non décrit à l'entrée : réputé en bon état (article 1731 du Code civil) ». La ligne reste « à vérifier », au cas où l'élément figurerait à l'entrée sous un autre nom.

## Pour la prochaine séance (10 décembre)

- **Choisir l'hébergeur** (UE) avec l'administratrice : présenter 2 ou 3 options simples, avec leurs prix. Ensuite : nom de domaine, service d'envoi d'e-mails (SMTP), demande de « rétention zéro » auprès d'Anthropic, installation (Docker, HTTPS, sauvegardes), puis un essai complet en conditions réelles. Estimation donnée : 1 à 2 semaines, selon les démarches.
- Écran de gestion de la bibliothèque pour les deux administrateurs : quand elle le souhaitera.
- Crédits d'IA utilisés le 9 décembre : environ 9,80 € (4 analyses complètes, 7 comparaisons seules, dont 2 ratées).

## Mise en ligne sur le VPS OVH (10 décembre)

- Nom de domaine créé chez OVH et relié au serveur (VPS Ubuntu 24.04), projet cloné dans `/opt/comparatif-edl` avec une clé de déploiement.
- E-mails : Gmail (mot de passe d'application) refusé par Google (535 BadCredentials) malgré une configuration correcte ; abandonné. Envoi par **Brevo** (`smtp-relay.brevo.com`, port 587, identifiant `…@smtp-brevo.com` tout en minuscules, clé SMTP « Comparatif EDL 2 » de 90 caractères, **expire le 10 décembre 2027** ou après 90 jours sans envoi). Test de connexion SMTP réussi depuis le conteneur. Expéditeur : l'adresse Gmail de l'administratrice ; à remplacer par une adresse au nom du domaine (authentification du domaine dans Brevo : enregistrements DNS chez OVH).
- Première installation : la construction Docker échouait (`playwright.config.ts` importait `tests/e2e/mails`, exclu de l'image). Corrigé en excluant `playwright.config.ts` et `vitest.config.mts` de l'image (`.dockerignore`).
- Installation relancée avec succès ; le `.env` existant étant conservé, le compte administrateur a été créé à la main avec `creer-compte`.
- Première connexion réussie en HTTPS sur le site en ligne (code reçu via Brevo).
- Reste à faire : essai complet d'un dossier en ligne, demande de « rétention zéro » auprès d'Anthropic, copie des sauvegardes hors du serveur.

## Premier essai en ligne et retours (10 décembre)

- Analyse en échec (« service momentanément indisponible ») : la clé IA du serveur avait été collée trois fois (318 caractères) pendant l'installation. Remplacée (106 caractères), essai d'appel réussi depuis le travailleur, analyse relancée avec succès.
- Retours de l'administratrice, intégrés :
  - **Ménage** : chaque élément du détail a une croix pour le retirer (par exemple des adhésifs déjà visibles sur les photos d'entrée) et peut être remis ; heures, montant et texte des travaux sont recalculés, toujours plafonnés par pièce. Détail conservé dans `Ligne.detailMenage` (`src/domain/menage.ts`). Les dossiers analysés avant cette version n'ont pas ce détail : relancer l'analyse pour l'obtenir.
  - **Sur devis sans montant** : plus de « montant manquant » ; la ligne affiche « sur devis » et le récapitulatif indique « N ligne(s) sur devis : montant(s) à venir, non compté(s) dans ce total » (à part des lignes incomplètes).
  - **Pastille grise « Bibliothèque »** retirée (prix de la bibliothèque = cas normal) ; « Modifié », « Estimé IA » et « Sur devis » restent.
  - **Refixation d'une poignée** : 10 min (0,17 h) au lieu de 0,25 h.
- Crochets adhésifs non décrits à l'entrée mais visibles sur les photos d'entrée : la ligne de crochets se supprime avec « … » puis « Supprimer » (déjà possible).
- Mise à jour du serveur faite (`deploy/mettre-a-jour.sh`) ; croix du ménage validée par l'administratrice sur un vrai dossier.

## Pour la prochaine séance (11 décembre)

- **Refonte de l'interface** de l'application, avec l'administratrice.
- Ensuite : bouton « Relancer l'analyse » sur un dossier déjà analysé (aujourd'hui, seulement après un échec) ; « rétention zéro » Anthropic ; copie des sauvegardes hors du serveur ; adresse d'envoi au nom du domaine (Brevo) ; clé SMTP Brevo à renouveler avant le 10/12/2027.
- Rappel : l'administratrice n'a pas d'accès direct pour Claude au serveur ; les commandes se font en copier-coller dans son terminal (VPS OVH, dossier `/opt/comparatif-edl`).
