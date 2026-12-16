/**
 * Textes juridiques de chiffrEDL (CGU, mentions légales, confidentialité). Base rédigée pour la phase de test, à faire
 * relire par un professionnel du droit avant la commercialisation. Les informations manquantes sont marquées « À COMPLÉTER ».
 */
export const A_COMPLETER = "[À COMPLÉTER]";

export const EDITEUR = {
  nom: A_COMPLETER, // nom et prénom, ou raison sociale
  forme: A_COMPLETER, // entrepreneur individuel (micro-entreprise), SAS, SARL…
  siege: A_COMPLETER, // adresse du siège
  siren: A_COMPLETER, // SIREN, et RCS si société
  directeurPublication: A_COMPLETER, // nom de la personne responsable du site
  email: "contact@comparatif-edl.fr",
  site: "https://comparatif-edl.fr",
};

export const HEBERGEUR = "OVH SAS, 2 rue Kellermann, 59100 Roubaix, France (serveur situé en France)";

export const SOUS_TRAITANTS = [
  { nom: "OVH SAS (OVHcloud)", role: "Hébergement du site, des données et des sauvegardes", lieu: "France" },
  { nom: "Anthropic PBC", role: "Service d'intelligence artificielle utilisé pour lire et comparer les états des lieux", lieu: "États-Unis (transfert encadré par les clauses contractuelles types de la Commission européenne)" },
  { nom: "Sendinblue SAS (Brevo)", role: "Envoi des e-mails de l'application (codes de connexion, liens de mot de passe)", lieu: "France / Union européenne" },
];

export type Section = { titre: string; paragraphes: string[] };
export type TexteLegal = { titre: string; maj: string; intro?: string; sections: Section[] };

const MAJ = "16 décembre 2026";

export const CGU: TexteLegal = {
  titre: "Conditions générales d'utilisation",
  maj: MAJ,
  intro: "Les présentes conditions encadrent l'utilisation du service chiffrEDL par les professionnels de l'immobilier. Créer un compte ou utiliser le service vaut acceptation de ces conditions.",
  sections: [
    {
      titre: "1. Objet du service",
      paragraphes: [
        "chiffrEDL est un logiciel en ligne qui aide les agences immobilières et les professionnels de la gestion locative à préparer le décompte des réparations locatives et la restitution du dépôt de garantie, à partir des états des lieux d'entrée et de sortie.",
        "Le service lit les documents déposés, compare l'entrée et la sortie, propose des lignes d'imputation chiffrées (travaux, prix, vétusté) et produit des documents imprimables.",
      ],
    },
    {
      titre: "2. Un outil d'aide à la décision",
      paragraphes: [
        "Les propositions du service, notamment celles produites par l'intelligence artificielle, sont indicatives. Elles peuvent comporter des erreurs ou des oublis, en particulier lorsque les documents sont peu lisibles ou incomplets.",
        "L'utilisateur reste seul responsable de la vérification, de la modification et de la validation de chaque ligne, des montants retenus et des documents qu'il transmet au locataire ou au propriétaire. Il lui appartient de respecter la réglementation applicable (notamment la loi du 6 juillet 1989 et ses textes d'application).",
      ],
    },
    {
      titre: "3. Accès au service et compte",
      paragraphes: [
        "Le service est réservé aux professionnels. Pendant la phase de test, les comptes sont ouverts sur invitation de l'éditeur.",
        "L'utilisateur choisit un mot de passe d'au moins 12 caractères et le garde confidentiel. Une vérification par code envoyé par e-mail est demandée à la connexion. Toute utilisation du compte est réputée faite par son titulaire ; en cas de doute sur la sécurité du compte, l'utilisateur change son mot de passe et prévient l'éditeur.",
      ],
    },
    {
      titre: "4. Prix",
      paragraphes: [
        "Pendant la phase de test, le service est gratuit. Les conditions tarifaires de la version commerciale seront communiquées avant leur entrée en vigueur ; l'utilisateur restera libre de ne pas y souscrire.",
      ],
    },
    {
      titre: "5. Obligations de l'utilisateur",
      paragraphes: [
        "L'utilisateur ne dépose que des documents qu'il est en droit de traiter dans le cadre de son activité (mandat de gestion, location) et informe les personnes concernées (locataires, propriétaires) conformément au RGPD.",
        "Il s'interdit toute utilisation contraire à la loi, toute tentative d'accès aux données d'un autre compte et toute action de nature à perturber le fonctionnement du service.",
      ],
    },
    {
      titre: "6. Données et confidentialité",
      paragraphes: [
        "Pour les données personnelles contenues dans les dossiers, l'utilisateur est responsable du traitement et l'éditeur agit en qualité de sous-traitant, au sens de l'article 28 du RGPD. Les engagements de l'éditeur sont décrits dans la politique de confidentialité, qui fait partie des présentes conditions.",
        "Chaque agence n'a accès qu'à ses propres dossiers. Un dossier supprimé reste 30 jours dans la corbeille, puis il est effacé définitivement avec ses documents et ses photos.",
      ],
    },
    {
      titre: "7. Disponibilité",
      paragraphes: [
        "L'éditeur s'efforce d'assurer l'accès au service en continu, sans garantie de disponibilité permanente. Des interruptions peuvent survenir pour maintenance ou en cas d'incident, notamment chez l'hébergeur ou le service d'intelligence artificielle. Les données font l'objet de sauvegardes quotidiennes.",
      ],
    },
    {
      titre: "8. Responsabilité",
      paragraphes: [
        "L'éditeur est tenu d'une obligation de moyens. Il ne saurait être tenu responsable des montants retenus ou restitués, ni des litiges entre l'utilisateur, le locataire et le propriétaire, ces décisions relevant de l'utilisateur après vérification.",
        "Dans les limites permises par la loi, la responsabilité de l'éditeur est limitée aux dommages directs et prouvés, et, pour la phase de test gratuite, exclue pour les dommages indirects.",
      ],
    },
    {
      titre: "9. Propriété intellectuelle",
      paragraphes: [
        "Le logiciel, sa marque, son logo et ses contenus (bibliothèque de prix, grille de vétusté, textes) appartiennent à l'éditeur. L'utilisateur bénéficie d'un droit d'utilisation personnel, non exclusif et non transférable, pendant la durée de son compte.",
        "Les documents déposés et les dossiers restent la propriété de l'utilisateur.",
      ],
    },
    {
      titre: "10. Durée et fin du compte",
      paragraphes: [
        "Le compte est ouvert pour une durée indéterminée. L'utilisateur peut demander sa fermeture à tout moment par e-mail ; ses données sont alors supprimées dans un délai de 30 jours, sauf obligation légale de conservation. L'éditeur peut suspendre un compte en cas de manquement grave aux présentes conditions.",
      ],
    },
    {
      titre: "11. Modification des conditions",
      paragraphes: [
        "L'éditeur peut faire évoluer les présentes conditions. Les utilisateurs sont informés de toute modification importante avant son entrée en vigueur.",
      ],
    },
    {
      titre: "12. Droit applicable",
      paragraphes: [
        "Les présentes conditions sont soumises au droit français. En cas de litige, les parties recherchent d'abord une solution amiable ; à défaut, les tribunaux compétents sont ceux du ressort du siège de l'éditeur.",
      ],
    },
  ],
};

export const MENTIONS: TexteLegal = {
  titre: "Mentions légales",
  maj: MAJ,
  sections: [
    {
      titre: "Éditeur du site",
      paragraphes: [
        `Nom ou raison sociale : ${EDITEUR.nom}`,
        `Forme juridique : ${EDITEUR.forme}`,
        `Siège : ${EDITEUR.siege}`,
        `SIREN / RCS : ${EDITEUR.siren}`,
        `Directeur de la publication : ${EDITEUR.directeurPublication}`,
        `Contact : ${EDITEUR.email}`,
      ],
    },
    { titre: "Hébergeur", paragraphes: [HEBERGEUR] },
    {
      titre: "Propriété intellectuelle",
      paragraphes: ["La marque chiffrEDL, le logo et l'ensemble des contenus du site sont protégés. Toute reproduction sans autorisation est interdite."],
    },
    {
      titre: "Cookies",
      paragraphes: [
        "Le site n'utilise que des cookies strictement nécessaires à la connexion : l'un pendant la vérification du code, l'autre pour garder l'utilisateur connecté. Il n'y a ni cookie publicitaire, ni outil de mesure d'audience ; aucun consentement n'est donc demandé.",
      ],
    },
  ],
};

export const CONFIDENTIALITE: TexteLegal = {
  titre: "Politique de confidentialité",
  maj: MAJ,
  intro: "Cette politique explique quelles données personnelles chiffrEDL traite, pourquoi, et quels sont vos droits.",
  sections: [
    {
      titre: "1. Les données des comptes",
      paragraphes: [
        "Pour les comptes des agences, l'éditeur est responsable du traitement. Données traitées : nom de l'agence, adresse e-mail de connexion, mot de passe (jamais enregistré en clair : seule une empreinte irréversible est conservée), informations facultatives de l'agence (logo, coordonnées, mentions), journaux de connexion.",
        "Finalité : fournir le service et sécuriser l'accès (base légale : exécution du contrat). Ces données sont conservées pendant la durée du compte, puis supprimées.",
      ],
    },
    {
      titre: "2. Les données des dossiers",
      paragraphes: [
        "Les états des lieux contiennent des données sur les locataires et les propriétaires : noms, adresses, dates, photographies du logement, montants. Pour ces données, l'agence est responsable du traitement et l'éditeur agit comme sous-traitant (article 28 du RGPD).",
        "L'éditeur s'engage à : ne traiter ces données que pour fournir le service, sur instruction de l'agence ; ne pas les utiliser à d'autres fins ; en garantir la confidentialité ; aider l'agence à répondre aux demandes des personnes concernées ; la prévenir sans délai en cas de violation de données ; supprimer les données à la fin du service.",
        "Durée : un dossier est conservé tant que l'agence ne le supprime pas. Supprimé, il reste 30 jours dans la corbeille, puis il est effacé avec ses documents et ses photos. Les sauvegardes de l'application sont conservées 14 jours ; l'hébergeur conserve en outre ses propres copies de sécurité, selon ses conditions.",
      ],
    },
    {
      titre: "3. Intelligence artificielle",
      paragraphes: [
        "Pour l'analyse, les documents d'un dossier sont transmis au service d'intelligence artificielle d'Anthropic, depuis notre serveur uniquement. Selon les conditions commerciales d'Anthropic, ces données ne servent pas à entraîner ses modèles et ne sont pas conservées au-delà du traitement, sauf obligation légale ou lutte contre les abus.",
      ],
    },
    {
      titre: "4. Sous-traitants",
      paragraphes: SOUS_TRAITANTS.map((s) => `${s.nom} — ${s.role} — ${s.lieu}.`),
    },
    {
      titre: "5. Sécurité",
      paragraphes: [
        "Connexion chiffrée (HTTPS), mot de passe et code de vérification par e-mail, cloisonnement des données par agence, liens d'accès aux fichiers signés et temporaires, sauvegardes quotidiennes.",
      ],
    },
    {
      titre: "6. Vos droits",
      paragraphes: [
        `Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité. Pour l'exercer, écrivez à ${EDITEUR.email}. Pour les données d'un dossier (locataire, propriétaire), adressez-vous d'abord à l'agence concernée ; l'éditeur l'aidera à vous répondre.`,
        "Vous pouvez aussi introduire une réclamation auprès de la CNIL (www.cnil.fr).",
      ],
    },
  ],
};
