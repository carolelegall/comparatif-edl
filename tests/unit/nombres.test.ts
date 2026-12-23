import { parserMontantCentimes, parserNombre, formaterEuros } from "@/src/domain/nombres";

test.each([["12,50", 1250], ["1 234,5", 123450], ["12.5 €", 1250], ["0", 0]])("%s", (s, c) =>
  expect(parserMontantCentimes(s)).toBe(c),
);
test("invalide", () => {
  expect(parserMontantCentimes("abc")).toBeNull();
  expect(parserMontantCentimes("-3")).toBeNull();
  expect(parserMontantCentimes("")).toBeNull();
  expect(parserMontantCentimes("1,2,3")).toBeNull();
});
test("parserNombre", () => {
  expect(parserNombre("12,5")).toBe(12.5);
  expect(parserNombre("1 234.5")).toBe(1234.5);
  expect(parserNombre("x")).toBeNull();
  expect(parserNombre("-1")).toBeNull();
});
test("format", () =>
  expect(formaterEuros(123450).replace(/[  ]/g, " ")).toBe("1 234,50 €"));
