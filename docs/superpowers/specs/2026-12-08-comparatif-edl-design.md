# Comparatif d'états des lieux et imputations locatives — Document de conception

Date : 8 décembre 2026
Statut : validé le 8 décembre 2026

## 1. Intention

Application commerciale, vendue par abonnement à des agences immobilières, qui compare l'état des lieux d'entrée et l'état des lieux de sortie d'un logement (souvent issus de logiciels différents) et propose automatiquement les imputations locatives : travaux à prévoir, part restant à la charge du locataire après vétusté, montants, et récapitulatif sur le dépôt de garantie.

Pourquoi : gagner un temps important sur une tâche répétitive, produire des montants justes et défendables face au locataire, et en faire un produit commercialisable. La propriétaire du produit (ci-après « l'administratrice ») pilote seule la bibliothèque de prix et les grilles de vétusté.

Critères de réussite :
- Un dossier se crée en glissant deux documents ; l'utilisateur n'a plus qu'à relire et ajuster.
- Les montants proposés sont proches de la réalité et justifiables (prix issus d'une bibliothèque maîtrisée, vétusté selon une grille explicite).
- L'interface est belle, claire, intuitive.
- Les accès sont sécurisés et non partageables entre agences.

## 2. Objectifs, non-objectifs, anti-objectifs

Objectifs :
- Lecture par IA d'EDL d'entrée et de sortie (PDF texte ou scannés, photos incluses), quel que soit le logiciel d'origine.
- Extraction : nouvelle adresse du locataire, dates d'entrée et de sortie, durée d'occupation, pièces, éléments, états, observations, photos.
- Tableau d'imputations modifiable.
- Vétusté calculée selon les grilles de l'administratrice.
- Récapitulatif dépôt de garantie.
- Partie détachable : alertes sécurité + charges propriétaires (sans prix).
- Courriers générés (PDF + Word) envoyés à l'utilisateur, jamais au locataire.
- Espace administratrice : bibliothèque de prix, grilles de vétusté, comptes clients, alertes de connexion.
- Abonnements payants, CGU.

Non-objectifs :
- Aucun envoi direct au locataire.
- Pas de relecture/validation par un tiers : « validé » est un statut de suivi personnel.
- Pas de gestion locative (loyers impayés, régularisation de charges) dans la première version.
- Pas de réalisation des états des lieux eux-mêmes (l'outil consomme des EDL existants).
- Pas de prix sur les charges propriétaires.

Anti-objectifs (échec même si « ça marche ») :
- Une interface compliquée ou chargée.
- Des montants injustifiables (prix inventés à la volée sans source maîtrisée).
- La partie « charges propriétaires / sécurité » qui part par erreur chez le locataire.
- Des comptes partagés librement entre agences.
- Une proposition de l'IA appliquée à la bibliothèque de base sans l'accord de l'administratrice.

## 3. Contraintes

- Données personnelles (noms, adresses, photos de logements) : conformité RGPD, hébergement en France / UE, chiffrement au repos et en transit, contrat de sous-traitance avec chaque prestataire (hébergeur, IA, paiement, e-mail).
- Le service d'IA doit traiter les documents sans conserver ni réutiliser les données (option sans rétention / sans entraînement).
- Utilisable sur PC et Mac : application web installable (PWA ou enveloppe de bureau).
- Les CGU (premier jet rédigé dans le projet) doivent être relues par un avocat avant commercialisation. Elles précisent que les imputations sont des propositions, que l'utilisateur reste seul responsable des montants retenus et envoyés, et interdisent le partage d'identifiants.
- Le cadre légal de référence : loi du 6 juillet 1989 (art. 7 et 22), décret n° 2016-382 (EDL), décret n° 87-712 (réparations locatives).

## 4. Approches envisagées

| Approche | Avantages | Inconvénients |
|---|---|---|
| **A. Application web (SaaS) installable sur PC/Mac** — retenue | Une seule version, mises à jour et bibliothèque de prix diffusées instantanément, accès multi-postes, modèle d'abonnement naturel, sécurité centralisée | Nécessite internet (déjà requis par l'IA) |
| B. Logiciel installé, données locales | Données sur le poste du client | IA en ligne de toute façon ; deux logiciels à maintenir ; diffusion des prix/grilles compliquée ; risque de perte de données |
| C. Outil sans code (type Bubble) | Maquette très rapide | Limité pour l'extraction et les calculs, dépendance à la plateforme, sécurité difficile à garantir pour un produit commercial |

Choix de l'administratrice : **A**. Construction par étapes (voir §11).

## 5. Rôles et comptes

**Administrateurs** : la propriétaire du produit est **administratrice principale** ; elle peut ajouter et supprimer d'autres administrateurs (chacun avec son propre identifiant et la double authentification). Elle ne peut pas être supprimée. Les autres administrateurs ont les mêmes droits qu'elle, sauf la gestion des administrateurs. *[Répartition des droits : choix du concepteur.]* Les modifications de la bibliothèque de prix et des grilles ne sont pas tracées au nom de l'administrateur qui les fait *(demandé le 9 décembre 2026)*.

Droits des administrateurs :
- Gère la bibliothèque de prix de base et les grilles de vétusté.
- Reçoit les propositions de l'IA (ajout ou réévaluation de prix) et les accepte ou les refuse une par une ; rien n'est appliqué sans son accord. Chaque proposition affiche ancien prix, nouveau prix, justification.
- Crée, suspend, supprime les comptes agences ; règle le nombre de postes autorisés par agence.
- Voit les alertes de connexion suspecte.
- **Utilise l'application gratuitement et sans limite** *(demandé le 9 décembre 2026)* : chaque administrateur dispose de son propre espace de travail (dossiers, tableau, documents), identique à celui d'une agence, sans abonnement, sans quota de dossiers et sans facturation. Ses dossiers restent privés comme ceux d'une agence. Le coût IA de ces dossiers est suivi dans les statistiques, mais jamais facturé.
- Ne voit pas le contenu des dossiers des agences (confidentialité). Pour le support, l'agence peut ouvrir un accès temporaire à un dossier précis, révocable. *[Choix du concepteur.]*

**Agence (un compte = une connexion par agence)** : un seul identifiant partagé au sein de l'agence (pas d'utilisateurs individuels) ; l'historique indique donc le poste et l'heure, pas une personne.
- Ne voit pas et ne modifie pas la bibliothèque de base ni les grilles.
- Dans ses dossiers, peut modifier tout prix, toute quantité, tout % de vétusté, toute ligne ; passer une ligne « sur devis » ; ajouter/supprimer des lignes.

**Anti-partage des accès** :
- Double authentification (code par e-mail ou application d'authentification).
- Une seule session active à la fois ; une nouvelle connexion ferme la précédente et l'agence est avertie.
- Nombre de postes enregistrés limité (2 par défaut, réglable par l'administratrice par agence) ; nouveau poste = confirmation par code.
- Détection de connexions suspectes (lieux éloignés, rythme anormal) remontée à l'administratrice, qui peut suspendre le compte.
- Interdiction du partage dans les CGU, avec suspension possible.

## 6. Parcours utilisateur (agence)

### 6.1 Accueil
- Bouton bien visible **« Créer un dossier »**.
- Compteurs : **À traiter**, **En cours**, **Validés (total)**.
- Liste des dossiers avec : adresse du logement, nom du locataire, date de sortie, statut, date limite de restitution du dépôt (1 mois si EDL conformes, 2 mois sinon — affichée à titre indicatif). *[Choix du concepteur.]*
- Recherche et filtre par statut.

Esquisse :
```
┌──────────────────────────────────────────────────────────────┐
│  [logo]  Comparatif EDL                       Agence X  ▾    │
├──────────────────────────────────────────────────────────────┤
│   À traiter    En cours     Validés                          │
│      4            2           127        [ + Créer un dossier ]│
│                                                              │
│  Rechercher…                     Filtre : [Tous ▾]           │
│  ─────────────────────────────────────────────────────────── │
│  12 rue des Lilas, Nantes · M. Durand · sortie 02/12  À traiter│
│  4 av. Foch, Rennes · Mme Petit · sortie 28/11       En cours │
│  …                                                           │
└──────────────────────────────────────────────────────────────┘
```

### 6.2 Création d'un dossier
1. Glisser-déposer : zone « EDL d'entrée » et zone « EDL de sortie » (PDF, images ; plusieurs fichiers acceptés par zone).
2. Saisie du montant du dépôt de garantie (pré-rempli si trouvé dans les documents).
3. Analyse par l'IA (indicateur de progression). Une fois l'analyse terminée, le dossier est « À traiter » ; il passe « En cours » à sa première ouverture. *[Choix du concepteur.]*
4. L'utilisateur arrive sur l'écran du dossier.

Statuts : **À traiter** (créé / analysé, pas encore ouvert ou modifié) → **En cours** (en cours de relecture) → **Validé** (suivi personnel ; reste modifiable). Un dossier reste modifiable tant qu'il n'est pas supprimé. Suppression avec confirmation.

### 6.3 Écran d'un dossier

**En-tête** : adresse du logement, locataire, nouvelle adresse du locataire (modifiable), date d'entrée, date de sortie, durée d'occupation (calculée, modifiable), dépôt de garantie. Les champs extraits peu sûrs sont signalés « à vérifier ».

**Partie 1 — Imputations locatives**

Tableau, **une ligne par dégradation**, lignes **regroupées par pièce** (un intertitre par pièce avec son sous-total TTC net ; pièces repliables à l'écran) :

| Colonne | Contenu |
|---|---|
| Pièce | ex. Chambre 1 |
| Élément | ex. Murs |
| État à l'entrée | état + observation (NF, BE, EU, ME…) |
| État à la sortie | état + observation |
| Photo | vignette de la dégradation (sortie), agrandissable ; photo d'entrée en comparaison si disponible |
| Travaux envisagés | ex. Rebouchage de 6 trous de cheville et mise en peinture |
| Domaine | lot / sous-lot, ex. « Revêtements — murs (peinture) », « Plomberie », « Électricité », « Menuiserie » |
| Vétusté | % d'abattement (et % restant au locataire), calculé, modifiable |
| Quantité | |
| Unité | u, m², ml, forfait… |
| Prix unitaire TTC | issu de la bibliothèque, ou « Sur devis » |
| Total TTC | brut, puis net après vétusté |

- Photo : si la photo extraite est absente ou mal cadrée, l'utilisateur peut en importer une (glisser-déposer ou sélection depuis l'ordinateur), la remplacer, ou en choisir une autre parmi toutes les photos extraites des EDL. Plusieurs photos par ligne possibles.
- Chaque ligne indique l'origine du prix : *Bibliothèque*, *Estimé par l'IA* (poste absent de la bibliothèque), *Modifié*, *Sur devis*.
- Une ligne « Sur devis » permet de saisir le montant du devis et de joindre le devis (PDF).
- Ajout / suppression / édition de ligne.

**Récapitulatif** (case dédiée) :
- Montant du dépôt de garantie
- Total des imputations (brut)
- Autres retenues : lignes libres (libellé + montant), ex. loyers ou charges impayés, provision de 20 % en attente de régularisation des charges de copropriété — validé. Reprises dans le courrier.
- Montant déduit au titre de la vétusté
- Net retenu (imputations après vétusté + autres retenues)
- Total dû par le locataire (si net > dépôt) **ou** somme à restituer au locataire (si net < dépôt)

**Partie 2 — détachable (agence / propriétaire, jamais jointe au courrier locataire)** :
- **Alertes sécurité** : éléments de sécurité non conformes relevés (DAAF absent/défectueux, prises arrachées, fils dénudés, garde-corps endommagé, etc.). Encadré très visible. Bouton « Imputer au locataire » qui crée une ligne dans la partie 1 (ex. DAAF retiré par le locataire).
- **Charges propriétaires** : usure normale, éléments dont la vétusté atteint 100 %, équipements défectueux non imputables. **Sans prix.**

Les deux parties sont visuellement bien distinctes à l'écran et produites dans des documents séparés.

**Historique** : journal des modifications du dossier (quoi, quand). *[Choix du concepteur.]*

### 6.4 Documents produits
- **Courrier de restitution du dépôt de garantie** adressé à la nouvelle adresse du locataire, avec récapitulatif et tableau des imputations en annexe (partie 1 uniquement). Formats PDF et Word (pour retouche).
- **Rapport détachable** (partie 2) : PDF séparé.
- Envoi : par e-mail **à l'utilisateur** et téléchargeables depuis le dossier. Jamais d'envoi au locataire.
- **Impression directe depuis le site** : bouton « Imprimer » pour le courrier, la partie 1 et la partie 2 (mise en page adaptée à l'impression A4, photos incluses).
- **Identité de l'agence sur les documents** *(décidé le 9 décembre 2026, avancé à l'étape 1)* : en-tête avec logo et nom commercial ; pied de page avec raison sociale, forme juridique, capital, adresse, téléphone, e-mail, RCS (ville + numéro), SIREN, et un champ libre facultatif « Mentions complémentaires ». L'agence renseigne et modifie elle-même ces informations dans sa page « Paramètres de l'agence » (logo PNG/JPEG importé) ; les champs vides n'apparaissent pas. Aucun justificatif (Kbis ou autre) n'est demandé.

## 7. Lecture des documents par l'IA

- Entrée : PDF (texte ou scanné) et images, de logiciels d'EDL variés.
- L'IA produit une structure normalisée : logement, locataire, nouvelle adresse, dates, puis pour chaque pièce et chaque élément : état, observations, photos rattachées.
- Les états sont ramenés à une échelle commune : **NF** (neuf), **BE** (bon état), **EU** (état d'usage), **ME** (mauvais état), plus « non constaté ». Les libellés propres à chaque logiciel (« très bon », « usagé », « dégradé »…) sont convertis vers cette échelle.
- Rapprochement entrée/sortie par pièce et par élément (les noms de pièces peuvent différer d'un logiciel à l'autre : « Chambre 1 » / « Chambre parent »).
- Pour chaque écart défavorable, l'IA propose : travaux, domaine, quantité, unité, et le poste correspondant de la bibliothèque de prix.
- Détection des éléments de sécurité non conformes et des charges propriétaires.
- Tout champ incertain est signalé « à vérifier » plutôt qu'inventé.

## 8. Prix

**Bibliothèque de base** (gérée par l'administratrice) :
- Postes : libellé, domaine/lot, unité, prix unitaire TTC (fourniture + pose), catégorie de vétusté rattachée, date de mise à jour.
- Remplie initialement par l'IA à partir des prix du marché, puis contrôlée par l'administratrice.
- L'IA propose périodiquement (mensuellement) des ajouts et réévaluations à partir de sources publiques (prix d'enseignes de bricolage et de référentiels de prix du bâtiment), chaque proposition citant ses sources ; l'administratrice accepte / refuse. Rien n'est appliqué sans accord. Les prix saisis par les agences ne sont jamais utilisés (isolation des données). *[Choix du concepteur.]*
- Les postes estimés par l'IA en cours de dossier (absents de la bibliothèque) remontent à l'administratrice comme propositions d'ajout, réduites au libellé, à l'unité et au prix estimé (aucune donnée du dossier).

**Gros postes** (peinture, remise en état importante) : proposés « Sur devis » par défaut ; l'utilisateur saisit le montant de son devis.

**Petits postes** (rebouchage, tringle, joint, ampoule…) : prix issu de la bibliothèque ; à défaut, estimation de l'IA signalée comme telle.

Les clients modifient les prix uniquement dans leurs dossiers, jamais dans la bibliothèque.

## 9. Vétusté

Paramétrable entièrement par l'administratrice (catégories, durées de vie, règles). Les agences peuvent modifier le % sur une ligne de leur dossier.

**Revêtements** (peinture, papier peint, sols plastiques, moquette, parquet stratifié, et revêtements souples assimilés) — grille fournie par l'administratrice, durée de vie 7 ans. Carrelage, faïence et parquet massif suivent la table des autres éléments (25 ans) — validé. d = durée d'occupation en années (décimale).

| Entrée → sortie | % restant au locataire |
|---|---|
| NF → ME | 100 % si d ≤ 1 ; sinon max(0 ; 100 − 16,66 × (d − 1)) |
| BE → ME | max(0 ; 85,7 − 14,29 × d) (nul à 6 ans) |
| EU → ME | max(0 ; 40 − 13,33 × d) (nul à 3 ans) |

Validé par l'administratrice.

**Autres éléments** — durées de vie proposées, issues des grilles usuelles des accords collectifs de location (à recouper sur ces sources avant intégration), modifiables :

| Élément | Durée de vie |
|---|---|
| Joints silicone, flexible de douche, abattant WC | 5 ans |
| Électroménager, luminaires | 8 ans |
| Robinetterie, mécanisme de chasse, quincaillerie, bouches VMC | 10 ans |
| Volets roulants, chauffe-eau, radiateurs, prises/interrupteurs, placards, plinthes | 15 ans |
| Sanitaires, portes intérieures | 20 ans |
| Carrelage, faïence, parquet massif, menuiseries extérieures | 25 ans |

Même principe que la grille des revêtements, mis à l'échelle de la durée de vie L (validé par l'administratrice) :
- NF → ME : 100 % la 1ʳᵉ année, puis baisse linéaire jusqu'à 0 % à L ans.
- BE → ME : départ à (L − 1) / L, baisse de 100/L % par an, nul à L − 1 ans.
- EU → ME : départ à 40 %, nul à 3/7 × L ans.
- Élément présent dans aucune table : durée de vie par défaut 10 ans, signalé à l'administratrice pour classement. *[Choix du concepteur.]*

**Cas hors grille** (validés) :
- ME → ME : pas d'imputation.
- NF → BE, BE → EU : usure normale, pas d'imputation, ligne listée en charges propriétaires.
- Vétusté à 100 % : pas d'imputation, ligne listée en charges propriétaires.
- NF → EU : usure normale par défaut, pas d'imputation ; l'utilisateur peut créer la ligne s'il l'estime anormale. *[Choix du concepteur.]*
- État d'entrée « non constaté » : traité comme BE (présomption de bon état, art. 1731 C. civ.), ligne signalée « à vérifier ». *[Choix du concepteur.]*
- Dégradation sans changement d'état (ex. trous ponctuels sur un mur EU→EU) : proposée en imputation selon l'observation, avec vétusté selon l'état d'entrée. *[Choix du concepteur.]*
- Éléments manquants ou cassés (clés, badges, télécommandes, ampoules, accessoires) : 100 % au locataire, sans vétusté. *[Choix du concepteur.]*
- Nettoyage : imputable, sans vétusté. *[Choix du concepteur.]*

Montant net d'une ligne = total TTC × % restant au locataire. Vétusté déduite = total brut − net.

## 10. Sécurité et conformité

- Hébergement France/UE, chiffrement en transit (HTTPS) et au repos (base et fichiers).
- Isolation stricte des données par agence.
- Double authentification, session unique, postes limités, alertes (§5).
- Journal des connexions et des actions sensibles.
- Sauvegardes quotidiennes.
- Durée de conservation des dossiers et documents définie dans les CGU / politique de confidentialité ; suppression définitive à la suppression du dossier ou du compte.
- **Suppression automatique** *(décidée le 8 décembre 2026, mise en place à l'étape 2)* : chaque dossier est supprimé définitivement (base, documents, photos) 3 ans après sa création. Durée réglable par l'administratrice (paramètre unique, en mois) ; à raccourcir si le conseil juridique le recommande. La date de suppression prévue est affichée sur le dossier, et un bandeau prévient l'agence 1 mois avant.
- Documents à produire : CGU, CGV (abonnement), politique de confidentialité, mentions légales. Premier jet rédigé, relecture par avocat obligatoire.

## 11. Facturation et volume

Formules d'abonnement mensuel (ou annuel avec remise), sans engagement, définies et modifiables par l'administratrice dans son espace. *[Proposition du concepteur, validée sur le principe ; montants à fixer par l'administratrice.]*
- **Essai gratuit** : 14 jours, 3 dossiers, sans carte bancaire.
- **Administrateurs** : gratuits et illimités, exclus de toute facturation et de tout quota (§5). Aucune autre offre gratuite illimitée.
- **Formules par paliers** selon le nombre de dossiers inclus par mois (ex. ~10, ~30, ~80), avec dossiers supplémentaires facturés à l'unité au-delà.
- Le coût IA par dossier (quelques dizaines de centimes à quelques euros) est suivi dans l'espace administratrice pour ajuster les prix.
- Conséquence technique : comptage des dossiers analysés par agence et par mois dès l'étape 1 ; paiement en ligne (carte, prélèvement SEPA) à l'étape 3.
- **Paiement et facturation automatiques (étape 3)** *(confirmé le 9 décembre 2026)* : souscription et paiement depuis le site via un prestataire de paiement agréé (ex. Stripe, GoCardless ou Mollie ; choix à l'étape 3) — carte bancaire et prélèvement SEPA avec mandat signé en ligne. Aucune donnée bancaire ne transite ni n'est stockée sur nos serveurs. Prélèvement automatique chaque mois (ou chaque année), facture générée et envoyée automatiquement par e-mail à l'agence, téléchargeable dans son espace, avec les mentions légales françaises (numérotation continue, TVA, SIREN). Relances automatiques en cas d'échec de paiement, puis suspension du compte après délai ; l'administratrice voit l'état des paiements. Conformité à la réforme de la facturation électronique B2B (plateforme agréée) à vérifier avec l'expert-comptable.

Volume : inconnu. Dimensionner pour un démarrage modeste (quelques dizaines d'agences, quelques centaines de dossiers/mois) avec une architecture qui monte en charge sans refonte : analyse IA en tâche de fond avec notification quand le dossier est prêt.

**Phase de test** : l'administratrice utilise d'abord l'application seule pour ses propres dossiers ; les tarifs des formules seront fixés ensuite. L'étape 1 ne comporte donc pas d'inscription publique ni de paiement : les comptes sont créés par l'administratrice.

## 12. Étapes de construction

1. **Cœur** : comptes et connexion sécurisée, accueil (compteurs, liste), création de dossier par glisser-déposer, lecture IA, tableau d'imputations modifiable, vétusté, récapitulatif, export PDF.
2. **Documents et partie détachable** : courriers PDF + Word, envoi à l'utilisateur, alertes sécurité, charges propriétaires, historique, suppression automatique des dossiers (§10).
3. **Commercialisation** : espace administratrice complet (bibliothèque, propositions IA, grilles, comptes), abonnements payants, anti-partage avancé (postes, alertes), CGU/CGV, application installable PC/Mac.

## 13. Laissé au constructeur

- Choix précis des technologies (framework web, base de données, hébergeur UE, service d'IA avec option sans rétention, paiement, e-mail transactionnel, génération PDF/Word), dans le respect des contraintes §3 et §10.
- Design visuel détaillé (doit être beau, sobre, clair).
- Modèle de données détaillé, format exact de la structure extraite par l'IA.
- Stratégie de test de la lecture IA (constituer un jeu d'EDL réels de plusieurs logiciels, anonymisés).
- Texte exact des courriers (modèle proposé, validé par l'administratrice).
