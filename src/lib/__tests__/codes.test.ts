import { describe, expect, it } from "vitest";
import { generateAccessCode, hashAccessCode } from "../codes";

describe("códigos de acesso", () => {
  it("formato XXXXX-XXXXX sem caracteres ambíguos", () => {
    const code = generateAccessCode();
    expect(code).toMatch(/^[2-9A-HJ-KM-NP-Z]{5}-[2-9A-HJ-KM-NP-Z]{5}$/);
  });
  it("hash ignora maiúsculas, espaços e hífen", () => {
    expect(hashAccessCode("abcde-fghjk", "s")).toBe(hashAccessCode(" ABCDE FGHJK ", "s"));
  });
});
