import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, COST, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`;
}

/** Sem hash (conta que não existe), gasta o mesmo tempo e recusa: a demora não revela quem tem conta. */
export async function checkPassword(password: string, stored: string | null) {
  const [salt, hash] = (stored ?? `${"A".repeat(22)}.${"A".repeat(43)}`).split(".").map((x) => Buffer.from(x, "base64url"));
  const same = timingSafeEqual(await derive(password, salt), hash);
  return same && stored != null;
}

const boxKey = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "", "powerbase:autenticador", 32));

/** O segredo do autenticador precisa ser lido de volta, então vai cifrado para o banco. */
export function seal(text: string, secret: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", boxKey(secret), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function unseal(sealed: string, secret: string) {
  const raw = Buffer.from(sealed, "base64url");
  const d = createDecipheriv("aes-256-gcm", boxKey(secret), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
