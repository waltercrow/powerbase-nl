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

describe("off season de teste (2026)", () => {
  it("em dezembro de 2026 o padrão é a temporada de teste, que não mistura com 2027", () => {
    const p = parsePeriod(undefined, new Date("2026-12-27T12:00:00Z"));
    expect(p).toMatchObject({ key: "2026", from: "2026-01-01", to: "2026-12-31" });
    expect(p.label).toMatch(/teste/);
    expect(parsePeriod("2027")).toMatchObject({ from: "2027-01-01", label: "Temporada 2027" });
    expect(parsePeriod("tudo")).toMatchObject({ from: null, to: null });
  });
});
