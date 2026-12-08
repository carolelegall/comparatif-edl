import type { Role } from "./client";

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
