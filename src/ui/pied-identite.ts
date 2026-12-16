/** Texte de pied de page de l'impression (identique à celui de la feuille de style : le pied d'identité le reprend). */
export const TEXTE_BAS_DE_PAGE = "Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence.";
/** Pied de page du document « Points de sécurité » (sans montants). */
export const TEXTE_BAS_SECURITE = "Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence.";

/** Signes tolérés tels quels dans une chaîne CSS : lettres, chiffres, espace et quelques signes de ponctuation sans effet. */
const SUR = /^[\p{L}\p{N} .,:'()/+&@#%€·–’-]$/u;

/**
 * Chaîne CSS entre guillemets, par liste blanche : seuls les signes sûrs passent tels quels, TOUT autre point de code
 * (guillemet, barre oblique, retours chariot, sauts de page, NUL, accolades, U+2028…) est écrit en échappement
 * `\HHHHHH ` (six chiffres hexadécimaux puis une espace). Le saut de ligne devient `\00000A ` (affiché avec `white-space: pre`).
 */
export function chaineCss(texte: string): string {
  let sortie = "";
  for (const c of texte) sortie += SUR.test(c) ? c : `\\${c.codePointAt(0)!.toString(16).toUpperCase().padStart(6, "0")} `;
  return `"${sortie}"`;
}

const SIGNES_PAR_LIGNE = 95; // prudent : ~140 mm en 7,5 pt, bien en deçà de la boîte de marge (~160 mm)
const LIGNES_MAX = 9; // identité seule ; la phrase légale s'y ajoute
const HAUTEUR_LIGNE_MM = 3.6;
export const MARGE_BASSE_MAX_MM = 45;

/** Coupe un paragraphe en lignes d'au plus `SIGNES_PAR_LIGNE` signes (aux espaces, sinon au milieu d'un mot trop long). */
function couper(paragraphe: string): string[] {
  const lignes: string[] = [];
  let courante = "";
  for (let mot of paragraphe.split(/ +/).filter(Boolean)) {
    while (mot.length > SIGNES_PAR_LIGNE) {
      if (courante) { lignes.push(courante); courante = ""; }
      lignes.push(mot.slice(0, SIGNES_PAR_LIGNE));
      mot = mot.slice(SIGNES_PAR_LIGNE);
    }
    if (courante && courante.length + 1 + mot.length > SIGNES_PAR_LIGNE) { lignes.push(courante); courante = mot; }
    else courante = courante ? `${courante} ${mot}` : mot;
  }
  if (courante) lignes.push(courante);
  return lignes.length ? lignes : [""];
}

/**
 * Règle @page du pied d'identité (null si rien à afficher). Le texte est coupé ici en lignes explicites, limitées à
 * `LIGNES_MAX` (la dernière finit par « … » si le texte est tronqué) : la hauteur est donc connue, la marge basse
 * (bornée à `MARGE_BASSE_MAX_MM`) la contient toujours, et la phrase légale reste sur sa propre ligne, sous l'identité.
 * Le numéro de page reste dans sa propre boîte de marge.
 */
export function cssPiedIdentite(ligne: string, mentions: string | null, texteBas: string = TEXTE_BAS_DE_PAGE): string | null {
  const paragraphes = [ligne, ...(mentions ? mentions.split("\n") : [])].filter((p) => p.trim());
  if (paragraphes.length === 0) return null;
  let lignes = paragraphes.flatMap(couper);
  if (lignes.length > LIGNES_MAX) {
    lignes = lignes.slice(0, LIGNES_MAX);
    lignes[LIGNES_MAX - 1] = `${lignes[LIGNES_MAX - 1].slice(0, SIGNES_PAR_LIGNE - 1)}…`;
  }
  const marge = Math.min(MARGE_BASSE_MAX_MM, Math.ceil(15 + 3 + (lignes.length + 1) * HAUTEUR_LIGNE_MM));
  const contenu = chaineCss([...lignes, texteBas].join("\n"));
  return `@page { margin-bottom: ${marge}mm; @bottom-left { content: ${contenu}; white-space: pre; line-height: 1.35; } @bottom-right { padding-top: 3mm; } }`;
}
