import { calculerRecap, montantsLigne, type LigneCalcul } from "@/src/domain/recap";

const l = (o: Partial<LigneCalcul>): LigneCalcul => ({ quantite: 1, prixUnitaireCentimes: 10000, surDevis: false, montantDevisCentimes: null, pctLocataire: 50, ...o });
test("récap complet", () => {
  const r = calculerRecap({ lignes: [l({}), l({ quantite: 2, prixUnitaireCentimes: 2500, pctLocataire: 100 })], autresRetenuesCentimes: [3000], depotCentimes: 80000 });
  expect(r).toMatchObject({ totalBrut: 15000, vetusteDeduite: 5000, netImputations: 10000, autresRetenues: 3000, netRetenu: 13000, totalDu: 0, aRestituer: 67000, lignesIncompletes: 0 });
});
test("dû par le locataire", () => expect(calculerRecap({ lignes: [l({ prixUnitaireCentimes: 120000, pctLocataire: 100 })], autresRetenuesCentimes: [], depotCentimes: 80000 }).totalDu).toBe(40000));
test("dépôt absent", () => expect(calculerRecap({ lignes: [l({})], autresRetenuesCentimes: [], depotCentimes: null }).totalDu).toBe(5000));
test("sur devis sans montant et vétusté inconnue", () => {
  const r = calculerRecap({ lignes: [l({ surDevis: true }), l({ pctLocataire: null })], autresRetenuesCentimes: [], depotCentimes: 0 });
  expect(r.lignesIncompletes).toBe(1); expect(r.lignesSurDevis).toBe(1); expect(r.netImputations).toBe(0);
});
test("sur devis avec montant, arrondi au centime", () => {
  expect(montantsLigne(l({ surDevis: true, montantDevisCentimes: 9999, pctLocataire: 33.33 }))).toEqual({ brut: 9999, net: 3333 });
  expect(montantsLigne(l({ quantite: 1.5, prixUnitaireCentimes: 333 }))).toEqual({ brut: 500, net: 250 });
});
