import type { CategorieVetuste, Poste } from "@prisma/client";
import { construireLignes } from "@/src/dossiers/construire-lignes";
import type { Comparaison } from "@/src/ia/schemas";

const categories = [
  { id: "c1", code: "REVETEMENT", libelle: "Revêtement", type: "LINEAIRE", dureeVieAns: 7 },
  { id: "c2", code: "L10", libelle: "Équipement 10 ans", type: "LINEAIRE", dureeVieAns: 10 },
  { id: "c3", code: "DEFAUT", libelle: "Par défaut", type: "LINEAIRE", dureeVieAns: 10 },
  { id: "c4", code: "SANS", libelle: "Sans vétusté", type: "SANS_VETUSTE", dureeVieAns: null },
] as CategorieVetuste[];

const postes = [
  { id: "p1", code: "TRINGLE", libelle: "Tringle", domaine: "Équipement", unite: "u", prixCentimes: 3500, surDevisParDefaut: false, aValider: true, categorieId: "c2" },
  { id: "p2", code: "PEINTURE_PIECE", libelle: "Peinture pièce", domaine: "Peinture", unite: "pièce", prixCentimes: 90000, surDevisParDefaut: true, aValider: true, categorieId: "c1" },
] as Poste[];

type Constat = Comparaison["constats"][number];
const constat = (o: Partial<Constat> = {}): Constat => ({
  piece: "Séjour", element: "Murs", type: "DEGRADATION", etatEntreeLibelle: "Bon état", observationEntree: null,
  etatSortieLibelle: "Dégradé", observationSortie: "trous", travaux: "Rebouchage", domaine: "Peinture",
  categorieCode: "REVETEMENT", posteCode: null, quantite: 1, unite: "u", prixEstimeEuros: null, photoRefs: [], incertain: false, ...o,
});
const comp = (cs: Partial<Constat>[]): Comparaison => ({ constats: cs.map(constat) });
const ctx = (dureeAnnees: number | null = 3) => ({ postes, categories, dureeAnnees });

describe("construireLignes", () => {
  it("poste de bibliothèque + vétusté", () => {
    const { lignes } = construireLignes(comp([{ posteCode: "TRINGLE", etatEntreeLibelle: "Neuf", categorieCode: "L10" }]), ctx(3));
    expect(lignes[0]).toMatchObject({ origine: "BIBLIOTHEQUE", prixUnitaireCentimes: 3500, pctLocataire: 77.78, posteId: "p1", categorieId: "c2", surDevis: false });
  });
  it("gros poste sur devis", () => {
    const { lignes } = construireLignes(comp([{ posteCode: "PEINTURE_PIECE" }]), ctx());
    expect(lignes[0]).toMatchObject({ surDevis: true, origine: "SUR_DEVIS", prixUnitaireCentimes: null, posteId: "p2" });
  });
  it("estimation IA", () => {
    const { lignes } = construireLignes(comp([{ prixEstimeEuros: 18.5 }]), ctx());
    expect(lignes[0]).toMatchObject({ prixUnitaireCentimes: 1850, origine: "ESTIME_IA", posteId: null, surDevis: false });
  });
  it("objet repris par le propriétaire : ligne gardée, 0 €, 0 % locataire, à vérifier", () => {
    const { lignes } = construireLignes(
      comp([{ type: "REPRIS_PROPRIETAIRE", posteCode: "TRINGLE", prixEstimeEuros: 400, etatEntreeLibelle: "Bon" }]),
      ctx(),
    );
    expect(lignes[0]).toMatchObject({ prixUnitaireCentimes: 0, pctLocataire: 0, pctModifie: true, aVerifier: true, posteId: null, origine: "ESTIME_IA", categorieId: "c4", surDevis: false });
  });
  it("un forfait prise en charge et déplacement par corps de métier chiffré, à vérifier s'il y en a plusieurs", () => {
    const forfait = { id: "pf", code: "FORFAIT_PRISE_EN_CHARGE_ET_DEPLACEMENT", libelle: "Forfait", domaine: "Divers", unite: "u", prixCentimes: 5500, surDevisParDefaut: false, aValider: false, categorieId: "c4" } as Poste;
    const c = comp([
      { domaine: "Électricité", prixEstimeEuros: 10 },
      { domaine: "Plomberie", prixEstimeEuros: 20 },
      { domaine: "electricite", prixEstimeEuros: 5 },
      { domaine: "Nettoyage", type: "REPRIS_PROPRIETAIRE" },
      { domaine: "Peinture", prixEstimeEuros: 30 },
      { domaine: "Menuiserie", posteCode: "PEINTURE_PIECE" },
    ]);
    const { lignes } = construireLignes(c, { postes: [...postes, forfait], categories, dureeAnnees: 3 });
    const forfaits = lignes.filter((l) => l.posteId === "pf");
    expect(forfaits.map((l) => l.domaine)).toEqual(["Électricité", "Plomberie", "Divers"]);
    expect(forfaits[2].element).toBe("Prise en charge et déplacement");
    expect(forfaits[0]).toMatchObject({ piece: "Prise en charge et déplacement", prixUnitaireCentimes: 5500, pctLocataire: 100, aVerifier: true, quantite: 1 });
    expect(lignes.at(-1)!.posteId).toBe("pf");
    // Une ligne à 0 % locataire (vétusté totale) ne déclenche pas de forfait.
    const vetusteTotale = construireLignes(comp([{ domaine: "Plomberie", prixEstimeEuros: 20, categorieCode: "REVETEMENT" }]), { postes: [...postes, forfait], categories, dureeAnnees: 15 }).lignes;
    expect(vetusteTotale.filter((l) => l.posteId === "pf")).toHaveLength(0);
    const seul = construireLignes(comp([{ domaine: "Plomberie", prixEstimeEuros: 20 }]), { postes: [...postes, forfait], categories, dureeAnnees: 3 }).lignes;
    expect(seul.filter((l) => l.posteId === "pf")).toHaveLength(1);
    expect(seul.find((l) => l.posteId === "pf")!.aVerifier).toBe(false);
    expect(construireLignes(comp([{ domaine: "Plomberie", prixEstimeEuros: 20 }]), ctx()).lignes).toHaveLength(1);
  });
  it("tout le ménage regroupé en une ligne avec le total des heures et le détail par pièce", () => {
    const menage = { id: "pm", code: "MENAGE_A_L_HEURE", libelle: "Ménage (à l'heure)", domaine: "Nettoyage", unite: "h", prixCentimes: 5500, surDevisParDefaut: false, aValider: false, categorieId: "c4" } as Poste;
    const c = comp([
      { piece: "Cuisine", type: "NETTOYAGE", posteCode: "MENAGE_A_L_HEURE", quantite: 1.5, travaux: "graisses brûlées sur la plaque", photoRefs: ["S1"] },
      { piece: "Cuisine", posteCode: "TRINGLE" },
      { piece: "Séjour", type: "NETTOYAGE", posteCode: "MENAGE_A_L_HEURE", quantite: 0.5, travaux: "traces noires sur la porte", photoRefs: ["S2"] },
    ]);
    const { lignes } = construireLignes(c, { postes: [...postes, menage], categories, dureeAnnees: 3 });
    const m = lignes.filter((l) => l.posteId === "pm");
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ piece: "Ménage", quantite: 2, unite: "h", prixUnitaireCentimes: 5500, photoRefs: ["S1", "S2"] });
    expect(m[0].travaux).toBe("Ménage : 2 h au total. Cuisine (1 h 30) : graisses brûlées sur la plaque ; Séjour (30 min) : traces noires sur la porte");
    // Plafond : une chambre ne dépasse jamais 25 min (nettoyage de la pièce).
    const plafonne = construireLignes(comp([
      { piece: "Chambre", type: "NETTOYAGE", posteCode: "MENAGE_A_L_HEURE", quantite: 0.67, travaux: "sols (20 min) ; placard (20 min)" },
    ]), { postes: [...postes, menage], categories, dureeAnnees: 3 }).lignes;
    expect(plafonne[0].quantite).toBeCloseTo(25 / 60);
    expect(plafonne[0].travaux).toBe("Ménage : 25 min au total. Chambre (25 min) : nettoyage de la pièce, temps maximum de la pièce — sols (20 min) ; placard (20 min)");
    expect(lignes.map((l) => l.piece)).toEqual(["Cuisine", "Ménage"]);
  });
  it("détartrage : un forfait selon le nombre total d'éléments (20 € jusqu'à 2, 40 € à partir de 3)", () => {
    const petit = { id: "d1", code: "DETARTRAGE_FORFAIT_1_A_2_ELEMENTS", libelle: "Détartrage, forfait 1 à 2 éléments", domaine: "Nettoyage", unite: "forfait", prixCentimes: 2000, surDevisParDefaut: false, aValider: false, categorieId: "c4" } as Poste;
    const grand = { ...petit, id: "d3", code: "DETARTRAGE_FORFAIT_3_A_7_ELEMENTS", libelle: "Détartrage, forfait 3 à 7 éléments", prixCentimes: 4000 } as Poste;
    const tres = { ...petit, id: "d8", code: "DETARTRAGE_FORFAIT_8_ELEMENTS_ET_PLUS", libelle: "Détartrage, forfait 8 éléments et plus", prixCentimes: 6000 } as Poste;
    const d = (piece: string, n: number, travaux: string) => ({ piece, type: "NETTOYAGE" as const, posteCode: "DETARTRAGE_FORFAIT_1_A_2_ELEMENTS", quantite: n, travaux });
    const ctxD = { postes: [...postes, petit, grand, tres], categories, dureeAnnees: 3 };
    const deux = construireLignes(comp([d("Cuisine", 1, "évier"), d("WC", 1, "cuvette")]), ctxD).lignes;
    expect(deux).toHaveLength(1);
    expect(deux[0]).toMatchObject({ piece: "Détartrage", posteId: "d1", quantite: 1, prixUnitaireCentimes: 2000 });
    expect(deux[0].travaux).toBe("Détartrage : 2 éléments entartrés (Détartrage, forfait 1 à 2 éléments). Cuisine : évier ; WC : cuvette");
    const trois = construireLignes(comp([d("Cuisine", 2, "évier, robinetterie"), d("Salle de bains", 1, "douchette")]), ctxD).lignes;
    expect(trois[0]).toMatchObject({ posteId: "d3", prixUnitaireCentimes: 4000 });
    const huit = construireLignes(comp([d("Cuisine", 3, "évier, robinetterie, faïence"), d("Salle de bains", 5, "lavabo, robinetterie, baignoire, douchette, faïence")]), ctxD).lignes;
    expect(huit[0]).toMatchObject({ posteId: "d8", prixUnitaireCentimes: 6000 });
    expect(construireLignes(comp([d("WC", 1, "cuvette")]), ctxD).lignes[0]).toMatchObject({ posteId: "d1", prixUnitaireCentimes: 2000 });
  });
  it("laissé par le locataire : ligne à vérifier, prix et part locative à saisir, sans vétusté", () => {
    const { lignes } = construireLignes(comp([{ type: "LAISSE_PAR_LOCATAIRE", element: "Étagère", posteCode: "TRINGLE", prixEstimeEuros: 50 }]), ctx(15));
    expect(lignes[0]).toMatchObject({ prixUnitaireCentimes: null, pctLocataire: null, pctModifie: true, aVerifier: true, posteId: null, categorieId: "c4", surDevis: false });
  });
  it("élément non décrit à l'entrée : réputé en bon état, et dit sur la ligne", () => {
    const { lignes } = construireLignes(comp([{ etatEntreeLibelle: "", observationEntree: null }, { etatEntreeLibelle: "Non constaté", observationEntree: "vide" }]), ctx(3));
    expect(lignes[0]).toMatchObject({ etatEntree: "BE", obsEntree: "Élément non décrit à l'entrée : réputé en bon état (article 1731 du Code civil)" });
    expect(lignes[1].obsEntree).toBe("Élément non décrit à l'entrée : réputé en bon état (article 1731 du Code civil) — vide");
    expect(lignes[0].pctLocataire).toBe(construireLignes(comp([{ etatEntreeLibelle: "Bon état" }]), ctx(3)).lignes[0].pctLocataire);
  });
  it("usure normale et sécurité hors tableau", () => {
    const r = construireLignes(comp([{ type: "USURE_NORMALE" }, { type: "SECURITE" }]), ctx());
    expect(r.lignes).toHaveLength(0);
    expect(r.horsTableau).toHaveLength(2);
  });
  it("manquant sans vétusté", () => {
    const { lignes } = construireLignes(comp([{ type: "MANQUANT", categorieCode: "L10" }]), ctx(6));
    expect(lignes[0]).toMatchObject({ pctLocataire: 100, categorieId: "c4" });
  });
  it("non constaté à vérifier", () => {
    const nc = construireLignes(comp([{ etatEntreeLibelle: "", prixEstimeEuros: 10 }]), ctx(3)).lignes[0];
    const be = construireLignes(comp([{ etatEntreeLibelle: "Bon état", prixEstimeEuros: 10 }]), ctx(3)).lignes[0];
    expect(nc.aVerifier).toBe(true);
    expect(nc.pctLocataire).toBe(be.pctLocataire);
    expect(be.aVerifier).toBe(false);
  });
  it("incertain → à vérifier", () => {
    expect(construireLignes(comp([{ incertain: true }]), ctx()).lignes[0].aVerifier).toBe(true);
  });
  it("la catégorie du poste prime sur celle de l'IA", () => {
    const l = construireLignes(comp([{ posteCode: "TRINGLE", etatEntreeLibelle: "Neuf", categorieCode: "REVETEMENT" }]), ctx(3)).lignes[0];
    expect(l.categorieId).toBe("c2");
    expect(l.pctLocataire).toBe(77.78);
  });
  it("catégorie inconnue → à vérifier", () => {
    expect(construireLignes(comp([{ categorieCode: "XYZ" }]), ctx()).lignes[0].aVerifier).toBe(true);
  });
  it("aucun prix exploitable → prix null, à vérifier", () => {
    for (const c of [{ prixEstimeEuros: null }, { posteCode: "INVENTE" }, { prixEstimeEuros: -5 }, { prixEstimeEuros: Number.NaN }]) {
      expect(construireLignes(comp([c]), ctx()).lignes[0]).toMatchObject({ prixUnitaireCentimes: null, origine: "ESTIME_IA", aVerifier: true, posteId: null });
    }
  });
  it("poste inventé avec estimation valide → estimation, à vérifier", () => {
    expect(construireLignes(comp([{ posteCode: "INVENTE", prixEstimeEuros: 10 }]), ctx()).lignes[0]).toMatchObject({ prixUnitaireCentimes: 1000, origine: "ESTIME_IA", aVerifier: true });
  });
  it("durée inconnue", () => {
    expect(construireLignes(comp([{}]), ctx(null)).lignes[0].pctLocataire).toBeNull();
  });
  it("catégorie inconnue → DEFAUT", () => {
    expect(construireLignes(comp([{ categorieCode: "XYZ" }]), ctx()).lignes[0].categorieId).toBe("c3");
  });
  it("quantité invalide → 1 et à vérifier ; unité vide → u", () => {
    const l = construireLignes(comp([{ quantite: 0, unite: "" }, { quantite: Number.NaN }]), ctx()).lignes;
    expect(l[0]).toMatchObject({ quantite: 1, unite: "u", aVerifier: true });
    expect(l[1]).toMatchObject({ quantite: 1, aVerifier: true });
  });
  it("ordre des pièces par première apparition, ordre dans la pièce, photoRefs", () => {
    const { lignes } = construireLignes(
      comp([{ piece: "B" }, { piece: "A", photoRefs: ["S1"] }, { piece: "B" }]), ctx());
    expect(lignes.map((l) => [l.piece, l.ordrePiece, l.ordre])).toEqual([["B", 0, 0], ["B", 0, 1], ["A", 1, 0]]);
    expect(lignes[2].photoRefs).toEqual(["S1"]);
  });
  it("reporte états et observations", () => {
    const l = construireLignes(comp([{ etatEntreeLibelle: "Neuf", etatSortieLibelle: "Mauvais état", observationEntree: "ok" }]), ctx()).lignes[0];
    expect(l).toMatchObject({ etatEntree: "NF", etatSortie: "ME", obsEntree: "ok", obsSortie: "trous" });
  });
});

describe("FauxClientIA.comparer", () => {
  it("renvoie la fixture valide, ou la surcharge", async () => {
    const { FauxClientIA } = await import("@/src/ia/client");
    const { Comparaison } = await import("@/src/ia/schemas");
    const vide = { entree: {} as never, sortie: {} as never, postes: [], categories: [] };
    const r = await new FauxClientIA().comparer(vide);
    expect(Comparaison.parse(r).constats.length).toBeGreaterThanOrEqual(6);
    expect(await new FauxClientIA({ comparer: async () => ({ constats: [] }) }).comparer(vide)).toEqual({ constats: [] });
  });
});
