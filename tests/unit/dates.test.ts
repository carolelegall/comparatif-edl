import { formaterDate, plusUnMois } from "@/src/ui/dates";

const limite = (iso: string) => formaterDate(plusUnMois(new Date(iso)));

describe("dates", () => {
  it("formate en jj/mm/aaaa à Paris", () => {
    expect(formaterDate(new Date("2026-12-02T12:00:00Z"))).toBe("02/12/2026");
  });
  it("31 janvier -> 28 février (année non bissextile)", () => expect(limite("2027-01-31T12:00:00Z")).toBe("28/02/2027"));
  it("31 janvier -> 29 février (année bissextile)", () => expect(limite("2028-01-31T12:00:00Z")).toBe("29/02/2028"));
  it("31 mars -> 30 avril", () => expect(limite("2026-03-31T12:00:00Z")).toBe("30/04/2026"));
  it("décembre -> janvier de l'année suivante", () => expect(limite("2026-12-15T12:00:00Z")).toBe("15/01/2027"));
  it("instant proche de minuit UTC : 1er décembre à Paris", () => {
    expect(formaterDate(new Date("2026-11-30T23:30:00Z"))).toBe("01/12/2026");
    expect(limite("2026-11-30T23:30:00Z")).toBe("01/01/2027");
  });
  it("heure d'été : 22:30 UTC le 30 juin = 1er juillet à Paris -> 01/08", () => {
    expect(limite("2026-06-30T22:30:00Z")).toBe("01/08/2026");
  });
});
