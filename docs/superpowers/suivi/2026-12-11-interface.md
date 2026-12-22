# Refonte de l'interface (11 décembre 2026)

Demandes de l'administratrice (texte d'origine résumé, à traiter une par une ; cocher au fur et à mesure).
Connexion faible : enregistrer et pousser après chaque étape.

## Écran du dossier (comparatif)
- [x] Photos trop petites : les mettre **sous les états d'entrée et de sortie**, en plus grand. Le reste de la page est jugé clair.

## Couleurs
- [x] Couleurs plus attractives mais douces, tons **sable**.

## Identité
- [ ] Nom de l'application : **chiffrEDL**. Logo et nom fournis par l'administratrice, à mettre dans le bandeau du haut (« cartouche »).

## Page d'accueil (liste des dossiers)
- [x] Interface plus « pro » avec un **menu à gauche** : tableau de bord (coordonnées…), paramètres du compte (moyen de paiement…), espace abonnement (formule choisie, autres formules, possibilité de changer), corbeille, archives, CGU, centre d'aide, déconnexion.
- [x] Sous le bandeau : « Bonjour et bienvenue sur chiffrEDL », puis **date et heure** au-dessus des dossiers.
- [x] Compteurs : « Dossiers créés » (au lieu de « À traiter ») et « Dossiers en cours », avec un **petit symbole** dans chaque case.
- [x] **Menu déroulant pour filtrer** les dossiers (à traiter, traités…) et **recherche par nom du propriétaire et du locataire**.
- [x] Sur chaque ligne de dossier : boutons **Archiver** et **Supprimer**.
- [x] **Corbeille 30 jours** : un dossier supprimé y reste 30 jours et peut être récupéré, puis il est effacé définitivement.
- [x] Archives : doute de l'administratrice sur le stockage, à discuter.

## Fait (11 décembre)
- Palette sable, nom chiffrEDL, photos 72×56 sous les états d'entrée / sortie (colonne Photo supprimée).
- Menu à gauche (Tableau de bord, Archives, Corbeille, Mon agence, Mon compte, Abonnement, Centre d'aide, CGU, Déconnexion) ; réduit aux icônes sur l'écran d'un dossier.
- Accueil : « Bonjour et bienvenue sur chiffrEDL », date et heure, cartes « Dossiers créés / en cours / validés » avec symboles, filtre déroulant, recherche (adresse, locataire, propriétaire), colonne Propriétaire.
- Nom du propriétaire : lu par l'IA (`proprietaireNom`), modifiable dans l'en-tête du dossier.
- Archives (archiver / désarchiver) et corbeille 30 jours (restaurer, effacer définitivement avec « SUPPRIMER », purge horaire par le travailleur). « Supprimer le dossier » envoie à la corbeille.
- Pages Mon compte, Abonnement (formules « bientôt disponibles »), Centre d'aide (FAQ), CGU (texte à fournir).
- Archives et stockage : expliqué à l'administratrice qu'archiver ne coûte rien de plus ; la vraie question est la durée de conservation (à définir, RGPD).

## Ensuite
- [x] Accueil sur le modèle de la maquette de l'administratrice (capture reçue) : menu pleine hauteur avec logo et carte agence en haut, date au-dessus de « Bonjour, bienvenue sur chiffrEDL » et sous-titre, bouton « Nouveau dossier » en haut à droite, cartes de chiffres avec icône à droite et sous-texte, bloc blanc « Dossiers récents » contenant recherche + filtre + tableau ; sable à la place du gris, le reste en blanc.
- Logo de l'administratrice à intégrer (en attente du fichier).
- Fait : accueil sur le modèle de la maquette (menu pleine hauteur avec logo et carte agence, réduit aux icônes sur l'écran du dossier ; cartes blanches sur fond sable). Tous les tests passent (unitaires, intégration, navigateur).
- À faire : intégrer le logo ; mettre le serveur à jour (`sudo bash deploy/mettre-a-jour.sh`).

## Couleurs du logo (11 décembre, fin de séance)
- L'administratrice a fourni un logo provisoire (bleu nuit et or) : recadré dans `public/marque/logo-chiffredl.jpg` (logo) et `public/marque/icone-chiffredl.jpg` (maison seule, menu réduit). À remplacer par le logo définitif.
- Palette : boutons principaux (Valider le dossier, Nouveau dossier) bleu nuit ; menu de gauche bleu nuit (fond du logo) avec texte crème et touches dorées ; fond sable clair ; cartes blanches.
- Vérifié le 13 décembre : tous les tests passent (369 unitaires et intégration, 64 navigateur) ; captures envoyées à l'administratrice. Reste : ses retours, puis mise à jour du serveur.

## Grille de vétusté LegalPlace (14 décembre) — décisions de l'administratrice
- Appliquer la grille de https://www.legalplace.fr/guides/grille-de-vetuste/ : par élément, durée de vie, franchise, taux d'abattement annuel, part résiduelle.
  Calcul : usure = (années − franchise) × taux, plafonnée à 100 − part résiduelle ; part locataire = 100 − usure.
  Exemple de la page : peinture (franchise 1 an, 15 %/an, 10 % résiduel), 5 ans → 40 % locataire ; 10 ans → 10 %.
- Élément « état d'usage » à l'entrée : considéré comme déjà à mi-vie (années comptées = durée d'occupation + moitié de la durée de vie).
- Éléments hors grille : portes intérieures, placards, plinthes, fenêtres et vitrages → valeurs du parquet (20 ans, 5 ans, 5 %, 25 %) ; volets, interphone, boîte aux lettres → valeurs de la quincaillerie (10 ans, 2 ans, 10 %, 20 %).
- Pendant ce temps : mise à jour du serveur bloquée, l'administratrice ne retrouve plus le mot de passe SSH du VPS (utilisateur ubuntu). L'espace client OVH (VPS-1 2027, OpenStack) ne propose pas de réinitialisation ; solution de repli : mode rescue.
- Fait (14 décembre) : grille appliquée (`src/domain/vetuste.ts`, `prisma/donnees/categories-vetuste.json`, postes reclassés dans `postes.json`). Les anciennes catégories restent en base pour les dossiers déjà analysés (marquées `actif = false`, plus proposées à l'IA). La grille s'appliquera aux nouvelles analyses et aux lignes recalculées (changement de dates ou d'état d'entrée) après la mise à jour du serveur (`deploy/mettre-a-jour.sh` relance le seed). Tous les tests passent.

## Mise à jour du serveur (15 décembre)
- Mot de passe SSH de l'utilisateur ubuntu réinitialisé par le mode rescue OVH (disque du système : /dev/sdb1 ; `mount /dev/sdb1 /mnt && chroot /mnt passwd ubuntu`), puis redémarrage normal. L'administratrice a enregistré le nouveau mot de passe. L'utilisateur ubuntu a sudo sans mot de passe.
- Mise à jour lancée en arrière-plan (résiste aux coupures) : `sudo nohup bash deploy/mettre-a-jour.sh > ~/maj.log 2>&1 &` puis `tail -f ~/maj.log` (le journal va dans le dossier personnel : /opt/comparatif-edl n'est pas accessible en écriture à ubuntu).
- Résultat : « Mise à jour terminée. », 18 catégories (grille LegalPlace), 158 postes. Nouvelle interface, couleurs bleu nuit et or, corbeille, archives et grille de vétusté en ligne.
- 15 décembre (soir) : retouches mises en ligne : accueil inversé (fond blanc, cases de chiffres et bloc Dossiers en sable, recherche / filtre / lignes en blanc) ; lignes « à vérifier » gardent leur fond jaune (choix de l'administratrice : « ça attire l'œil »).
- Rappel connexion : si la dernière ligne commence par `carolelegall@macbook`, la connexion SSH est retombée ; se reconnecter avant de lancer les commandes. Ne pas lancer `do-release-upgrade`.

## Illustrations de saison (15 décembre)
- Accueil, en haut au centre (entre « Bonjour, bienvenue sur chiffrEDL » et « Nouveau dossier ») : dessin au trait or / bleu nuit selon la date (`src/domain/saison.ts`, `src/ui/illustration-saison.tsx`), léger mouvement au survol. Masqué sur petit écran.
- Calendrier : Noël (1-26/12), Nouvel an (27/12-15/01), hiver, Pâques (semaine sainte + lundi), printemps, été, automne ; rentrée (1-7/09), Halloween (24/10-01/11), trêve hivernale (fin : 25-31/03 ; début : 02-08/11) ; jours fixes : Épiphanie, Chandeleur, Saint-Valentin, poisson d'avril, 1er mai, 8 mai, fête de la musique, 14 juillet, 11 novembre ; semaines des fêtes des mères et des pères. Tous validés par l'administratrice.
- 15 décembre : mise en ligne des retouches (écran du dossier harmonisé, propriétaire déplacé, durée en années et jours, illustrations de saison).

## Rétention zéro (ZDR) et facturation de l'IA (15 décembre, d'après la documentation Anthropic)
- Par défaut, avec Claude Opus 5.5 (pas un « Covered Model »), Anthropic ne conserve pas le contenu des échanges (documents envoyés, réponses) ; il ne s'en sert jamais pour l'entraînement sans accord. Exceptions quel que soit l'accord : contenu signalé par les systèmes de sécurité (jusqu'à 2 ans) ou obligation légale.
- La ZDR (« Legacy ZDR ») n'est pas en libre-service : demande à l'équipe commerciale d'Anthropic (claude.com/contact-sales), activée par organisation. L'usage dans la Console (bac à sable) n'est jamais couvert.
- L'application n'utilise que des fonctions éligibles : Messages API, PDF et images en ligne (base64, pas la Files API), sortie structurée (seul le schéma JSON est mis en cache 24 h, sans donnée personnelle), réflexion. À vérifier après l'activation : `fallbacks: "default"` (src/ia/client.ts) ne doit pas router vers un modèle exigeant 30 jours de rétention (Fable / Mythos).
- Facturation de l'API : pas d'abonnement ; crédits prépayés (minimum 5 $) ou facturation à l'usage, carte bancaire ; les forfaits claude.ai Max, Ultra et Team incluent des crédits API mensuels. Opus 5.5 : 4 $ / 20 $ par million de jetons (entrée / sortie). Coût mesuré : environ 0,65 à 0,80 € par analyse complète. Tarifs entreprise / volume sur demande.
- 15 décembre : message clair quand les crédits d'IA sont épuisés (« Crédits d'IA épuisés : rechargez votre compte Anthropic, puis relancez l'analyse. »), sans nouvelle tentative automatique.
- 15 décembre : demande de rétention zéro envoyée par e-mail à sales@anthropic.com (le formulaire refuse les adresses Gmail). En attente de réponse. À prévoir : une adresse e-mail au nom du domaine (création ou redirection OVH).

## Sauvegarde hors du serveur (15 décembre)
- Constat : l'option OVH « Backup automatisé » (formule Premium) est déjà active sur le VPS (dernier backup le 15/12/2026 à 18 h 09), ainsi qu'un « Snapshot ». Les backups OVH sont stockés hors du VPS et restaurent le serveur entier depuis l'espace client.
- Les sauvegardes de l'application (`./sauvegardes` : dump PostgreSQL cohérent + archive des fichiers, chaque jour, 14 jours) sont incluses dans ces backups : en cas de panne, on restaure le VPS, puis au besoin la base depuis le dernier dump (procédure du README).
- Limite connue : même fournisseur (OVH). Copie chiffrée vers un autre stockage possible plus tard (rclone vers un stockage objet), quand le site aura de vrais clients.
- 15 décembre (soir) : message « crédits d'IA épuisés » mis en ligne.
- Rappel programmé dans cette session pour le 26 décembre 2026 (9 h 47, heure de Paris) : relancer Anthropic si pas de réponse.
- 15 décembre : le menu affiche le nom commercial (« Mon agence ») s'il est rempli, sinon le nom du compte ; création d'un second compte (espace séparé) pour une amie de l'administratrice via creer-compte.
- Compte « EDL-Consult » (amie de l'administratrice) créé le 15 décembre ; premiers essais prévus le week-end suivant. Pas encore de réinitialisation de mot de passe dans l'application (à prévoir si besoin).
- 15 décembre : amélioration du nom dans le menu mise en ligne. En cours : mot de passe oublié (lien par e-mail, 1 h, usage unique), changement de mot de passe dans « Mon compte », pages de connexion aux couleurs de chiffrEDL.
- 16 décembre : mot de passe oublié + changement dans Mon compte + invitation à la création d'un compte (lien valable 7 jours pour choisir son mot de passe ; option --afficher-mot-de-passe). Tests : 384 unitaires/intégration, 65 navigateur.
- 16 décembre : création de compte depuis la page de connexion reportée (choix de l'administratrice). Piste retenue pour plus tard, tant qu'il n'y a pas de paiement : « Créer un compte » → demande enregistrée → e-mail à EMAIL_ADMIN avec un lien secret pour valider ou refuser → si validée, compte créé et invitation envoyée (envoyerInvitation). Sinon : essai gratuit limité une fois le paiement en place.
- 16 décembre : mis en ligne : page de connexion aux couleurs de chiffrEDL, mot de passe oublié, changement de mot de passe, invitation à la création d'un compte.

- 15/12 : mise à jour déployée et vérifiée par l'utilisatrice (connexion, mot de passe oublié, changement de mot de passe) : tout fonctionne.

- 16/12 : réponse automatique de sales@anthropic.com (boîte plus surveillée). Nouvelle voie : support.claude.com, connectée avec le compte de la console API, bouton de message, en collant la demande ZDR (docs/demarches/2026-12-15-demande-zdr-anthropic.md). Le formulaire contact-sales refuse les adresses Gmail : à réessayer plus tard avec une adresse au nom de domaine.

- 16/12 : échecs « service momentanément indisponible » sur un dossier réel (19 p + 24 p) : ce n était pas l IA mais l extraction des photos (pdfimages -png dépassait 120 s). Correctif : photos JPEG copiées sans ré-encodage (-j, ~7x plus rapide), délai porté à 300 s ; journal de la cause technique des échecs IA ajouté.

- À faire (demande du 16/12) : suivi de la consommation d IA par agence (jetons et coût enregistrés par analyse, total mensuel par agence visible dans Abonnement ; base de la future facturation).
- Avec ce suivi : quota d analyses par agence (selon l abonnement) ; au-delà, nouvelle analyse bloquée avec un message clair (dossiers existants toujours consultables).
- 16/12 (suite) : durée en années/mois/jours ; pages du menu fond blanc + cadres sable ; tableau du dossier sans défilement à 1280 px (« … » toujours visible) ; interrupteur vérifié / non vérifié ; ménage et détartrage : « + Ajouter un élément » dans le cadre (détartrage détaillé, forfait recalculé, migration detailDetartrage) ; photos conservées jusqu à 300 par PDF (IA : 90 max) ; ménage : applique/plafonnier 5 min.
- À faire (demande du 16/12) : risques de sécurité (détecteur de fumée DAAF absent ou défectueux, prise arrachée, fils dénudés, garde-corps…). Aujourd hui l IA les repère (type SECURITE) mais ils sont seulement stockés dans resultatIA (horsTableau), jamais affichés. À définir avec l utilisatrice : encadré d alerte sur le dossier et/ou ligne imputable.
- 16/12 soir : mise à jour déployée ; redirection OVH contact@comparatif-edl.fr → Gmail créée (MX OVH déjà en place) ; demande ZDR envoyée via le formulaire contact-sales avec cette adresse. Relance prévue le 26/12.
- 16/12 soir : points de sécurité affichés dans un encadré orangé sur le dossier (constats SECURITE de l IA) : constats à cocher, plusieurs possibles (Absent, Déposé, Ne fonctionne pas, Date NC), commentaire libre, bouton « Ajouter au tableau » (ligne chiffrée à vérifier) ; le point reste affiché. Migration suiviSecurite. Question ouverte : faire figurer ces points dans le PDF ?
- Décision 16/12 : les points de sécurité non ajoutés au tableau ne figurent pas dans le PDF (pas une charge locataire) ; ceux ajoutés y sont via leur ligne. Piste plus tard : récapitulatif « à signaler au propriétaire » séparé, si besoin.
- 16/12 : suivi de la consommation d IA par agence en place (table ConsommationIA, page Abonnement, npm run consommation). Coût observé sur un vrai dossier : ~0,60 € par lecture d EDL, soit ~1,20-1,60 € par analyse (à confirmer avec le suivi). Pistes d économie à tester : photos plus petites pour l IA, effort bas pour la lecture, Sonnet 5.5 pour la lecture.
- Décision 16/12 : essai gratuit = 5 analyses gratuites, sans carte bancaire ; ensuite nouvelles analyses bloquées (dossiers consultables). À faire avec l inscription publique et les quotas, à la commercialisation.
- 16/12 soir : bibliothèque par agence (prix propres, postes propres) + administration (bibliothèque commune, grille de vétusté) ; rôle administratrice via npm run administrateur -- --email … (à faire sur le serveur pour les deux comptes). Photos envoyées à l IA réduites à 1024 px.
- 16/12 essai réglages (dossier 19 p + 24 p, 117 + 217 photos) : actuel (Opus medium partout) 1,99 $, 6 min 22, 45 lignes, net 1 044 € ; économe (lecture Sonnet 5.5 low, comparaison Opus medium) 1,15 $ (-42 %), 4 min 25 (-30 %), 46 lignes, net 1 235 €. Mêmes constats pour l essentiel ; l économe oublie 3 lignes (retouche cadre placard entrée, repose rayon placard ch. 2, tonte pelouse) et en ajoute 4 (plinthes absentes ch. 2, éclat porte ch. 2, plinthe carrelage cuisine, champ meuble vasque). En attente de l avis de l administratrice. Activation : IA_MODELE_LECTURE=claude-sonnet-5-5 et IA_EFFORT_LECTURE=low dans le .env du serveur.
- 16/12 nuit : réglage économe ACTIF en production (IA_MODELE_LECTURE=claude-sonnet-5-5, IA_EFFORT_LECTURE=low dans /opt/comparatif-edl/.env ; vérifié dans le worker). Décision de l administratrice : qualité jugée équivalente. Tarifs à fixer après quelques analyses réelles (piste : crédits à l unité 5,90 € / lots, formule annuelle Essentiel + recharges).
- 16/12 : part à la charge du propriétaire dans le récapitulatif ; PDF propriétaire = répartition des travaux (travaux / locataire / propriétaire) + points de sécurité. Tarifs (pistes gardées, un peu plus cher justifié) : Essentiel 49 €/mois 25 dossiers (490 €/an), Pro 89 €/mois 60 dossiers, recharge 4,90 €, unité 9,90 €, essai 5 analyses. Concurrent direct Edelio : 49 €/mois, sans photos, IA, charge propriétaire.

## 22/12/2026 (suite)
- Fait et en ligne (db7533c) : ajout de ligne depuis la bibliothèque, menu des pièces, nom du dossier/PDF, « Chiffrage estimatif », alerte entrée/sortie inversées, colonne Propreté lue (ménage), clés laissées à l'agence, page de présentation, inscription en ligne + essai 5 analyses, grille de vétusté par compte (propositions comme la bibliothèque), HTTPS pour www.
- Inscription et présentation FERMÉES (INSCRIPTION_OUVERTE absent du .env serveur) : à ouvrir quand les prix seront fixés (après ~1 mois de test). Paiement en ligne à faire.
- E-mails : MX passés chez ImprovMX (gratuit) ; ImprovMX a reçu et transféré 2 messages. Tests faits depuis Gmail (Gmail les range dans « Envoyés ») : refaire un test depuis Outlook.
- À faire avant ouverture : authentifier le domaine dans Brevo (SPF/DKIM) pour que codes et invitations n'arrivent pas en spam.
- Commercialisation (plus tard) : référencement Google (page de présentation indexable, sitemap/robots, Google Search Console, fiche Google), prix des formules après ~20 analyses de test variées, paiement en ligne.
