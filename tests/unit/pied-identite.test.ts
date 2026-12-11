import { chaineCss, cssPiedIdentite, MARGE_BASSE_MAX_MM, TEXTE_BAS_DE_PAGE } from "@/src/ui/pied-identite";

/** Relit une chaîne CSS comme le ferait un navigateur ; échoue si la chaîne se termine avant la fin ou contient un signe brut interdit. */
function lireChaineCss(css: string): string {
  expect(css[0]).toBe('"');
  let i = 1;
  let sortie = "";
  while (i < css.length) {
    const c = css[i];
    if (c === '"') { expect(i).toBe(css.length - 1); return sortie; } // seul guillemet non échappé : le dernier
    if (c === "\\") {
      const m = /^\\([0-9A-F]{6}) /.exec(css.slice(i))!;
      expect(m, `échappement mal formé en ${i}`).not.toBeNull();
      sortie += String.fromCodePoint(parseInt(m[1], 16));
      i += m[0].length;
      continue;
    }
    expect(c, `signe brut non autorisé : ${JSON.stringify(c)}`).toMatch(/^[\p{L}\p{N} .,:'()/+&@#%€·–’-]$/u);
    sortie += c;
    i++;
  }
  throw new Error("chaîne non terminée");
}

const HOSTILES = [
  '"', "\\", "\r", "\f", "\0", "}", ";", "{", "@import url(http://evil)", "url(http://169.254.169.254/)", "</style><script>x</script>",
  " ", " ", "\v", "\x7f", "\u0085", "ligne1\nligne2", "😀 emoji", "Éléonore & Fils – 10 000 € · SAS",
  'ACME\r}}body{background:url(http://127.0.0.1:9/ssrf)}.recap{display:none}', "a\\\"; } body { display:none } /*",
];

describe("chaineCss", () => {
  for (const h of HOSTILES) {
    it(`ne peut pas terminer la chaîne : ${JSON.stringify(h).slice(0, 50)}`, () => {
      const css = chaineCss(h);
      expect(lireChaineCss(css)).toBe(h); // aller-retour exact : rien n'a échappé à la chaîne
      expect(css.slice(1, -1)).not.toMatch(/["\r\n\f\0{};<>]|\\(?![0-9A-F]{6} )/);
    });
  }
  it("garde lettres accentuées, chiffres et ponctuation courante tels quels", () => {
    expect(chaineCss("Éléonore, 12 rue d'Alsace")).toBe('"Éléonore, 12 rue d\'Alsace"');
  });
  it("encode le saut de ligne", () => {
    expect(chaineCss("a\nb")).toBe('"a\\00000A b"');
  });
});

describe("cssPiedIdentite", () => {
  it("rien à afficher -> null", () => expect(cssPiedIdentite("", null)).toBeNull());
  it("contient l'identité et la phrase légale, marge bornée même avec un texte énorme", () => {
    const css = cssPiedIdentite("x ".repeat(2000), "m ".repeat(250) + "\n".repeat(5))!;
    const marge = Number(/margin-bottom: (\d+)mm/.exec(css)![1]);
    expect(marge).toBeLessThanOrEqual(MARGE_BASSE_MAX_MM);
    const contenu = lireChaineCss(/content: ("[^;]*"); white-space/.exec(css)![1]);
    expect(contenu.endsWith(TEXTE_BAS_DE_PAGE)).toBe(true);
    expect(contenu).toContain("…");
    expect(contenu.split("\n").length).toBeLessThanOrEqual(10);
  });
});
