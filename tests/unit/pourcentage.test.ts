import { complementPct, parserPourcentage } from "@/src/domain/nombres";

test.each([
  ["30", 30], ["42,86", 42.86], ["0", 0], ["100", 100], ["12.5", 12.5], [" 70 ", 70],
  ["100,00", 100], ["100.0", 100], ["60 %", 60], ["60%", 60], ["0,5", 0.5], ["60,5 %", 60.5],
])("pourcentage valide %s", (s, n) => expect(parserPourcentage(s)).toBe(n));

test.each([
  "", "abc", "-1", "+5", "100,01", "101", "150", "12,345", "0,001", "1,2,3", "1e2", "1E2", "5 0", "50 €", "€", "%", "% 5", "60 %%", ",", "5,", ".5",
])("pourcentage invalide %s", (s) => expect(parserPourcentage(s)).toBeNull());

test("complément à 100 sans bruit flottant", () => {
  expect(complementPct(30)).toBe(70);
  expect(complementPct(57.14)).toBe(42.86);
  expect(complementPct(42.86)).toBe(57.14);
  expect(complementPct(99.99)).toBe(0.01);
  expect(complementPct(0.1)).toBe(99.9);
  expect(complementPct(100)).toBe(0);
  expect(complementPct(0)).toBe(100);
});
