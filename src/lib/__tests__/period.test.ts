import { describe, expect, it } from "vitest";
import { inPeriod, parsePeriod } from "../period";

describe("parsePeriod", () => {
  it("ano", () => {
    expect(parsePeriod("2027")).toMatchObject({ from: "2027-01-01", to: "2027-12-31", label: "Temporada 2027" });
  });
  it("mês com último dia correto", () => {
    expect(parsePeriod("2028-02")).toMatchObject({ from: "2028-02-01", to: "2028-02-29" });
  });
  it("tudo", () => {
    expect(parsePeriod("tudo")).toMatchObject({ from: null, to: null });
  });
  it("vazio cai no ano atual", () => {
    expect(parsePeriod(undefined, new Date("2027-05-10")).key).toBe("2027");
  });
  it("inPeriod", () => {
    const p = parsePeriod("2027-07");
    expect(inPeriod("2027-07-31", p)).toBe(true);
    expect(inPeriod("2027-08-01", p)).toBe(false);
  });
});
