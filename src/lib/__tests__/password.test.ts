import { describe, expect, it } from "vitest";
import { passwordRules } from "../password";
import { checkPassword, hashPassword, seal, unseal } from "../secrets";
import { matchTotp, newTotpSecret, totpAt, totpUri } from "../totp";

const good = (p: string, me: string[] = []) => passwordRules(p, me).every((r) => r.ok);

describe("critérios de senha", () => {
  it("aceita frase longa e senha aleatória", () => {
    expect(good("gato verde come pizza")).toBe(true);
    expect(good("x9$Lq2!vTz7#")).toBe(true);
  });
  it("recusa curta, repetida, comum e pessoal", () => {
    expect(good("x9$Lq2!vT")).toBe(false);
    expect(good("aaaaaaaaaaaaaaaa")).toBe(false);
    expect(good("Senha123456!")).toBe(false);
    expect(good("JoãoSilva2026", ["João Silva", "1234567"])).toBe(false);
  });
});

describe("autenticador", () => {
  // Vetores da RFC 6238 (SHA-1), com os 6 últimos dígitos.
  const rfc = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  it("segue a RFC 6238", () => {
    expect(totpAt(rfc, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(rfc, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(rfc, Math.floor(20000000000 / 30))).toBe("353130");
  });
  it("tolera só um intervalo de diferença", () => {
    expect(matchTotp(rfc, "287 082", 59_000)).toBe(1);
    expect(matchTotp(rfc, "287082", 89_000)).toBe(1);
    expect(matchTotp(rfc, "287082", 120_000)).toBeNull();
    expect(matchTotp(rfc, "abc", 59_000)).toBeNull();
  });
  it("gera segredo de 160 bits e endereço para o QR code", () => {
    const s = newTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(totpUri(s, "123")).toContain("otpauth://totp/Powerbase%20NL%3A123?secret=");
  });
});

describe("guarda dos segredos", () => {
  it("confere a senha e recusa conta inexistente", async () => {
    const h = await hashPassword("gato verde come pizza");
    expect(await checkPassword("gato verde come pizza", h)).toBe(true);
    expect(await checkPassword("gato verde come pizzas", h)).toBe(false);
    expect(await checkPassword("qualquer", null)).toBe(false);
  });
  it("cifra e recusa segredo adulterado", () => {
    const box = seal("ABC", "k");
    expect(unseal(box, "k")).toBe("ABC");
    expect(() => unseal(box, "outra")).toThrow();
  });
});
