import { piecePropre } from "@/src/domain/pieces";

test("une rubrique qui n'est pas une pièce est rangée sous « Logement »", () => {
  expect(piecePropre("Relevé de compteur")).toBe("Logement");
  expect(piecePropre("Relevés des compteurs")).toBe("Logement");
  expect(piecePropre("Compteurs")).toBe("Logement");
  expect(piecePropre("Chambre 2")).toBe("Chambre 2");
  expect(piecePropre("Cuisine")).toBe("Cuisine");
});
