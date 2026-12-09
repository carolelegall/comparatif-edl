import { complementPct, parserPourcentage } from "@/src/domain/nombres";

test.each([["30", 30], ["42,86", 42.86], ["0", 0], ["100", 100], ["12.5", 12.5], [" 70 ", 70]])("pourcentage valide %s", (s, n) =>
  expect(parserPourcentage(s)).toBe(n),
);
test.each(["", "abc", "-1", "100,01", "101", "150", "12,345", "1,2,3"])("pourcentage invalide %s", (s) =>
  expect(parserPourcentage(s)).toBeNull(),
);
test("complément à 100 sans bruit flottant", () => {
  expect(complementPct(30)).toBe(70);
  expect(complementPct(57.14)).toBe(42.86);
  expect(complementPct(0.1)).toBe(99.9);
  expect(complementPct(100)).toBe(0);
});
