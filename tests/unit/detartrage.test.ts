import { ajouterDetartrage, basculerDetartrage, detailDepuisTexte, lireDetailDetartrage, palierDetartrage, texteDetartrage, totalDetartrage } from "@/src/domain/detartrage";
import { ajouterElementMenage, calculerMenage, modifierTempsElement, texteSansTemps } from "@/src/domain/menage";

const detail = { elements: [{ piece: "Cuisine", texte: "évier", nombre: 1, retire: false }, { piece: "WC", texte: "cuvette", nombre: 2, retire: false }] };

test("paliers du forfait", () => {
  expect(palierDetartrage(0)).toBe("DETARTRAGE_FORFAIT_1_A_2_ELEMENTS");
  expect(palierDetartrage(2)).toBe("DETARTRAGE_FORFAIT_1_A_2_ELEMENTS");
  expect(palierDetartrage(3)).toBe("DETARTRAGE_FORFAIT_3_A_7_ELEMENTS");
  expect(palierDetartrage(8)).toBe("DETARTRAGE_FORFAIT_8_ELEMENTS_ET_PLUS");
});

test("total, retrait, ajout à la suite de sa pièce, texte", () => {
  expect(totalDetartrage(detail)).toBe(3);
  const moins = basculerDetartrage(detail, 1, true)!;
  expect(totalDetartrage(moins)).toBe(1);
  expect(basculerDetartrage(detail, 5, true)).toBeNull();
  const plus = ajouterDetartrage(detail, { piece: "Cuisine", texte: " robinet ", nombre: 1 });
  expect(plus.elements.map((e) => e.texte)).toEqual(["évier", "robinet", "cuvette"]);
  expect(ajouterDetartrage(detail, { piece: "Salle de bains", texte: "douche", nombre: 1 }).elements[2].piece).toBe("Salle de bains");
  expect(texteDetartrage(moins, "Forfait 1 à 2")).toBe("Détartrage : 1 élément entartré (Forfait 1 à 2). Cuisine : évier");
  expect(lireDetailDetartrage({ elements: [{ piece: "x" }] })).toBeNull();
  expect(lireDetailDetartrage(detail)).toEqual(detail);
});

test("ménage : ajout d'un élément dans une pièce existante (sans tenir compte des majuscules) ou nouvelle", () => {
  const m = { pieces: [{ piece: "Salon", plafondMinutes: 35, elements: [{ texte: "sols (10 min)", minutes: 10, retire: false }] }] };
  const a = ajouterElementMenage(m, { piece: "salon", texte: "crochets adhésifs", minutes: 10 }, 35);
  expect(a.pieces).toHaveLength(1);
  expect(a.pieces[0].elements[1]).toEqual({ texte: "crochets adhésifs (10 min)", minutes: 10, retire: false });
  expect(calculerMenage(a).heures).toBeCloseTo(20 / 60, 4);
  const b = ajouterElementMenage(m, { piece: "Garage", texte: "sol", minutes: 15 }, null);
  expect(b.pieces[1]).toMatchObject({ piece: "Garage", plafondMinutes: null });
});

test("ménage : changer le temps d'un élément met à jour le texte et le total", () => {
  const m = { pieces: [{ piece: "Cuisine", plafondMinutes: 90, elements: [{ texte: "four : graisse (40 min)", minutes: 40, retire: false }, { texte: "plafonnier", minutes: 10, retire: false }] }] };
  expect(texteSansTemps("four : graisse (40 min)")).toBe("four : graisse");
  const a = modifierTempsElement(m, 0, 0, 25)!;
  expect(a.pieces[0].elements[0]).toEqual({ texte: "four : graisse (25 min)", minutes: 25, retire: false });
  expect(modifierTempsElement(m, 0, 1, 5)!.pieces[0].elements[1].texte).toBe("plafonnier (5 min)");
  expect(calculerMenage(a).heures).toBeCloseTo(35 / 60, 4);
  expect(modifierTempsElement(m, 3, 0, 5)).toBeNull();
});

test("détartrage : détail reconstitué depuis le texte d'une ancienne ligne, total annoncé respecté", () => {
  expect(detailDepuisTexte("Détartrage : 2 éléments entartrés (Détartrage, forfait 1 à 2 éléments). Cuisine : évier ; WC : cuvette")).toEqual({
    elements: [{ piece: "Cuisine", texte: "évier", nombre: 1, retire: false }, { piece: "WC", texte: "cuvette", nombre: 1, retire: false }],
  });
  const d = detailDepuisTexte("Détartrage : 5 éléments entartrés (Forfait 3 à 7). Salle de bains : robinetterie, douchette et paroi ; WC : cuvette")!;
  expect(d.elements.map((e) => e.nombre)).toEqual([3, 2]);
  expect(totalDetartrage(d)).toBe(5);
  expect(detailDepuisTexte("Détartrage de la douche")).toBeNull();
});
