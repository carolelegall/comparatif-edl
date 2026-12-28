/** Contenu du centre d'aide : rubriques et questions-réponses (texte simple, sans jargon). */
export type QuestionAide = { q: string; r: string[] };
export type RubriqueAide = { id: string; titre: string; questions: QuestionAide[] };

export const AIDE: RubriqueAide[] = [
  {
    id: "demarrer",
    titre: "Bien démarrer",
    questions: [
      {
        q: "Comment créer un dossier ?",
        r: [
          "Sur le tableau de bord, cliquez sur « Nouveau dossier ».",
          "Déposez l'état des lieux d'entrée dans le premier cadre et celui de sortie dans le second (PDF, JPEG ou PNG, 50 Mo au plus par fichier). Un état des lieux en plusieurs fichiers peut être déposé en une fois.",
          "Indiquez le dépôt de garantie si vous le connaissez (facultatif), puis cliquez sur « Lancer l'analyse ».",
        ],
      },
      {
        q: "Combien de temps dure l'analyse ?",
        r: [
          "En général 5 à 10 minutes, selon le nombre de pages et de photos. Vous pouvez fermer la page ou continuer à travailler : le dossier se met à jour tout seul.",
        ],
      },
      {
        q: "Que lit l'analyse dans les états des lieux ?",
        r: [
          "L'adresse, le locataire, le propriétaire, les dates, le dépôt de garantie, puis, pièce par pièce, chaque élément avec son état à l'entrée et à la sortie, les observations et les photos.",
          "Elle compare l'entrée et la sortie et propose les lignes d'imputation : travaux, quantité, prix de la bibliothèque et vétusté. Tout reste modifiable : c'est vous qui validez.",
        ],
      },
      {
        q: "Les documents doivent-ils être anonymisés ?",
        r: [
          "Non. Les documents sont stockés sur notre serveur, en France. Pour l'analyse, ils sont transmis au service d'intelligence artificielle, qui ne s'en sert pas pour entraîner ses modèles et ne les garde pas au-delà du traitement, sauf obligation légale ou lutte contre les abus.",
        ],
      },
      {
        q: "L'analyse a échoué, que faire ?",
        r: [
          "Aucun document n'est perdu. Ouvrez le dossier et cliquez sur « Relancer ».",
          "Si le message parle de crédits d'IA épuisés, le compte du service d'IA doit être rechargé avant de relancer.",
        ],
      },
    ],
  },
  {
    id: "dossier",
    titre: "L'écran du dossier",
    questions: [
      {
        q: "Comment modifier une valeur (prix, quantité, travaux…) ?",
        r: [
          "Cliquez sur la valeur dans le tableau, modifiez-la, puis appuyez sur Entrée (ou cliquez ailleurs). Échap annule.",
          "Chaque modification est enregistrée aussitôt : « Enregistré » s'affiche en haut à droite. Le récapitulatif se recalcule tout seul.",
        ],
      },
      {
        q: "Que veulent dire les lignes en jaune « à vérifier » ?",
        r: [
          "L'analyse a un doute : état d'entrée non constaté, prix estimé faute de poste dans la bibliothèque, lecture incertaine… Passez la souris sur le triangle pour voir la raison.",
          "Une fois la ligne contrôlée, ouvrez le menu « … » de la ligne et choisissez « Marquer comme vérifié ». À l'inverse, « Marquer comme non vérifié » la remet en jaune.",
        ],
      },
      {
        q: "Comment ajouter ou supprimer une ligne ou une pièce ?",
        r: [
          "« + Ajouter une ligne » se trouve sur le bandeau de chaque pièce ; « + Ajouter une pièce » au-dessus du tableau.",
          "Pour supprimer une ligne : menu « … » de la ligne, puis « Supprimer ».",
        ],
      },
      {
        q: "Que signifie « sur devis » ?",
        r: [
          "Le montant n'est pas compté dans le total tant que le devis n'est pas saisi. Cliquez sur le prix pour saisir le montant du devis, et joignez le devis en PDF depuis le menu « … ».",
          "« Revenir au prix » (menu « … ») reprend le prix de la bibliothèque.",
        ],
      },
      {
        q: "Comment voir ou ajouter des photos ?",
        r: [
          "Les photos de l'entrée et de la sortie s'affichent sous les états de chaque ligne : cliquez dessus pour les agrandir côte à côte.",
          "Le petit bouton photo permet d'en choisir une parmi toutes celles des états des lieux (« Choisir dans les EDL ») ou d'importer une photo de votre ordinateur (« Importer »).",
        ],
      },
      {
        q: "À quoi servent les « autres retenues » ?",
        r: [
          "À ajouter ce qui n'est pas une dégradation : loyers ou charges impayés, provision en attente de régularisation des charges, clés non rendues… Indiquez un libellé et un montant.",
        ],
      },
      {
        q: "Que fait « Valider le dossier » ?",
        r: [
          "Le dossier passe au statut « Validé » sur le tableau de bord. Il reste modifiable : « Repasser en cours » annule la validation.",
        ],
      },
    ],
  },
  {
    id: "menage",
    titre: "Ménage et détartrage",
    questions: [
      {
        q: "Comment le ménage est-il calculé ?",
        r: [
          "Tout le ménage est regroupé en une seule ligne, au temps passé, pièce par pièce : chaque élément sale a un temps (four 40 min, sols 20 min, applique ou plafonnier 5 min…).",
          "Chaque pièce est plafonnée à son temps de nettoyage complet (cuisine 1 h 30, salle de bains 55 min, séjour 35 min, chambre ou WC 25 min, entrée 20 min).",
        ],
      },
      {
        q: "Comment retirer, ajouter un élément ou changer un temps ?",
        r: [
          "Dans le cadre du ménage : la croix retire un élément (la flèche le remet) ; cliquez sur le temps d'un élément, par exemple « (20 min) », pour le changer ; « + Ajouter un élément » ajoute un élément dans la même ligne.",
          "Les heures et le montant sont recalculés aussitôt.",
        ],
      },
      {
        q: "Comment fonctionne le détartrage ?",
        r: [
          "Les éléments entartrés de tout le logement sont comptés ensemble, et un forfait unique s'applique : 1 à 2 éléments, 3 à 7, ou 8 et plus.",
          "Dans le cadre du détartrage, la croix retire un élément et « + Ajouter un élément » en ajoute un : le forfait et son prix changent tout seuls.",
        ],
      },
    ],
  },
  {
    id: "prix",
    titre: "Bibliothèque de prix",
    questions: [
      {
        q: "D'où viennent les prix proposés ?",
        r: [
          "De votre bibliothèque de prix (menu « Bibliothèque de prix ») : une base commune de plus de 150 postes, que votre agence peut adapter à ses propres tarifs.",
          "Quand l'analyse ne trouve pas de poste correspondant, elle estime un prix : la ligne est alors « à vérifier », avec la mention « Estimé IA ».",
        ],
      },
      {
        q: "Comment mettre mes propres prix ?",
        r: [
          "Dans « Bibliothèque de prix », cherchez le poste puis cliquez sur son prix pour le remplacer. Le prix commun reste affiché en dessous ; la flèche le rétablit. Vous pouvez aussi cocher ou décocher « Sur devis ».",
          "« Ajouter un poste à ma bibliothèque » crée un poste propre à votre agence (libellé, domaine, unité, prix, catégorie de vétusté).",
          "Les changements s'appliquent aux nouvelles analyses ; les dossiers déjà analysés gardent leurs prix.",
        ],
      },
      {
        q: "Que veut dire la pastille sur « Bibliothèque de prix » ?",
        r: [
          "chiffrEDL a mis à jour des prix de la bibliothèque commune. Vos tarifs ne changent pas sans votre accord : ouvrez « Bibliothèque de prix » et, pour chaque poste, choisissez « Accepter » (le nouveau prix s'applique à vos prochaines analyses) ou « Garder mon prix ». « Tout accepter » et « Tout garder » traitent toutes les propositions d'un coup.",
        ],
      },
    ],
  },
  {
    id: "vetuste",
    titre: "Vétusté",
    questions: [
      {
        q: "Comment la vétusté est-elle calculée ?",
        r: [
          "Chaque élément a une durée de vie, une franchise (les premières années sans usure), un taux d'usure par an et une part résiduelle (ce qui reste toujours dû). Par exemple, une peinture : 7 ans, 1 an de franchise, 15 % par an, 10 % minimum.",
          "La colonne « Vétusté % » est l'usure retenue ; « Part locataire % » est ce qui reste à la charge du locataire (100 − vétusté).",
        ],
      },
      {
        q: "Et si l'état d'entrée est « usagé » ou non constaté ?",
        r: [
          "Un élément en état d'usage à l'entrée est compté comme déjà à mi-vie. Un élément en mauvais état à l'entrée n'est pas imputé au locataire. Un état non constaté est traité comme un bon état (la ligne est alors « à vérifier »).",
        ],
      },
      {
        q: "Puis-je changer le pourcentage ?",
        r: [
          "Oui : cliquez sur la vétusté ou sur la part locataire et saisissez la valeur. Une valeur modifiée à la main n'est plus recalculée si les dates changent.",
        ],
      },
      {
        q: "Comment est comptée la durée d'occupation ?",
        r: [
          "De la date d'entrée à la date de sortie, en années, mois et jours. Si une date est fausse, corrigez-la dans l'en-tête du dossier : la vétusté de toutes les lignes est recalculée.",
        ],
      },
    ],
  },
  {
    id: "securite",
    titre: "Points de sécurité",
    questions: [
      {
        q: "À quoi sert l'encadré orangé « Points de sécurité » ?",
        r: [
          "Il regroupe les problèmes de sécurité repérés par l'analyse (détecteur de fumée, prise arrachée, garde-corps…) et ceux que vous ajoutez avec « + Ajouter un point de sécurité » (catégorie et localisation).",
          "Pour chaque point, cochez un ou plusieurs constats (Absent, Déposé, Ne fonctionne pas, Date NC) et ajoutez un commentaire.",
        ],
      },
      {
        q: "Quand ajouter un point au tableau ?",
        r: [
          "Seulement si le locataire est en cause : « Ajouter au tableau » crée la ligne chiffrée dans la bonne pièce. Le point reste affiché dans l'encadré, avec la mention « Ajouté au tableau ».",
          "Un point qui n'est pas ajouté au tableau n'apparaît pas dans le PDF des imputations.",
        ],
      },
      {
        q: "Comment prévenir le propriétaire ?",
        r: [
          "« PDF propriétaire » (dans le récapitulatif ou l'encadré de sécurité) prépare le document propriétaire : la répartition des travaux ligne par ligne (montant, part du locataire, part du propriétaire) et les points de sécurité à traiter (localisation, constats, commentaire, prise en charge).",
        ],
      },
    ],
  },
  {
    id: "documents",
    titre: "PDF et impression",
    questions: [
      {
        q: "Comment obtenir le document des imputations ?",
        r: [
          "Dans le récapitulatif, « Télécharger le PDF » prépare le document, et « Imprimer » l'ouvre dans un nouvel onglet. Il reprend l'en-tête du dossier, les imputations par pièce avec leurs photos, les autres retenues et le récapitulatif.",
        ],
      },
      {
        q: "Comment mettre mon logo et mes mentions sur les documents ?",
        r: [
          "Dans « Mon agence » : logo, nom commercial, raison sociale, RCS, SIREN, coordonnées et mentions complémentaires (carte professionnelle, garantie…). Ils apparaissent en en-tête et en pied de chaque page.",
        ],
      },
    ],
  },
  {
    id: "rangement",
    titre: "Archives et corbeille",
    questions: [
      {
        q: "Comment archiver un dossier ?",
        r: [
          "Dans la liste des dossiers, cliquez sur « Archiver ». Le dossier quitte le tableau de bord mais reste consultable dans « Archives », d'où vous pouvez le désarchiver.",
        ],
      },
      {
        q: "Comment récupérer un dossier supprimé ?",
        r: [
          "Un dossier supprimé reste 30 jours dans la « Corbeille » : cliquez sur « Restaurer ». Après 30 jours, il est effacé définitivement, avec ses documents et ses photos.",
          "Pour l'effacer tout de suite, « Effacer définitivement » demande de taper SUPPRIMER : cette action est sans retour.",
        ],
      },
    ],
  },
  {
    id: "compte",
    titre: "Compte et connexion",
    questions: [
      {
        q: "Pourquoi un code m'est-il demandé à la connexion ?",
        r: [
          "Pour protéger les dossiers, un code à 6 chiffres est envoyé par e-mail après le mot de passe. Il est valable 10 minutes. Pensez à regarder dans les courriers indésirables.",
        ],
      },
      {
        q: "J'ai oublié mon mot de passe",
        r: [
          "Sur la page de connexion, cliquez sur « Mot de passe oublié ? » et indiquez votre adresse e-mail : vous recevez un lien, valable 1 heure, pour choisir un nouveau mot de passe.",
        ],
      },
      {
        q: "Comment changer mon mot de passe ?",
        r: [
          "Dans « Mon compte », rubrique « Changer de mot de passe » (12 caractères au moins). Vos autres appareils sont alors déconnectés.",
        ],
      },
    ],
  },
];

/** Adresse à laquelle les agences écrivent pour une question ou un problème. */
export const EMAIL_CONTACT = "contact@comparatif-edl.fr";
