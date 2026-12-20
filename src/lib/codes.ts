import { createHmac, randomInt } from "node:crypto";

// Sem 0/O, 1/I/L para evitar confusão ao digitar.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateAccessCode(): string {
  let code = "";
  for (let i = 0; i < 10; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

export function normalizeAccessCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export function hashAccessCode(code: string, secret: string): string {
  return createHmac("sha256", secret).update(normalizeAccessCode(code)).digest("hex");
}
