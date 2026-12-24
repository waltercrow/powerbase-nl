import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Código de 6 dígitos do aplicativo autenticador (RFC 6238: SHA-1, 30 segundos), aceito por todos os aplicativos.
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP = 30;

export function newTotpSecret(): string {
  let bits = "";
  for (const b of randomBytes(20)) bits += b.toString(2).padStart(8, "0");
  return bits.match(/.{5}/g)!.map((x) => ALPHABET[parseInt(x, 2)]).join("");
}

function decode(secret: string) {
  const bits = [...secret].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
}

export function totpAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", decode(secret)).update(msg).digest();
  const at = mac[19] & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Devolve o intervalo de tempo do código, ou null. Aceita um intervalo antes ou depois, para relógio desacertado. */
export function matchTotp(secret: string, code: string, now = Date.now()): number | null {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return null;
  const current = Math.floor(now / 1000 / STEP);
  for (const step of [current, current - 1, current + 1]) {
    if (timingSafeEqual(Buffer.from(totpAt(secret, step)), Buffer.from(digits))) return step;
  }
  return null;
}

export function totpUri(secret: string, account: string) {
  return `otpauth://totp/${encodeURIComponent(`Powerbase NL:${account}`)}?secret=${secret}&issuer=${encodeURIComponent("Powerbase NL")}`;
}
