import { generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { readFirebaseToken } from "../firebaseToken";

const PROJECT = "projeto-teste";
const now = () => Math.floor(Date.now() / 1000);
let good: Awaited<ReturnType<typeof generateKeyPair>>;
let other: typeof good;
beforeAll(async () => {
  [good, other] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
});

function sign(claims: Record<string, unknown> = {}, { key = good.privateKey, project = PROJECT, exp = now() + 3600 } = {}) {
  return new SignJWT({ email: "Ana@Example.com", email_verified: true, auth_time: now(), firebase: { sign_in_provider: "google.com" }, ...claims })
    .setProtectedHeader({ alg: "RS256" })
    .setSubject("uid1")
    .setIssuer(`https://securetoken.google.com/${project}`)
    .setAudience(project)
    .setExpirationTime(exp)
    .sign(key);
}
const read = (token: string) => readFirebaseToken(token, PROJECT, async () => good.publicKey);

describe("token do Firebase", () => {
  it("aceita o token certo e normaliza o e-mail", async () => {
    expect(await read(await sign())).toEqual({ uid: "uid1", email: "ana@example.com", google: true });
    expect((await read(await sign({ firebase: { sign_in_provider: "password" } })))?.google).toBe(false);
  });
  it("recusa assinatura, projeto e validade errados", async () => {
    expect(await read(await sign({}, { key: other.privateKey }))).toBeNull();
    expect(await read(await sign({}, { project: "outro" }))).toBeNull();
    expect(await read(await sign({}, { exp: now() - 60 }))).toBeNull();
    const [, body] = (await sign()).split(".");
    expect(await read(`${Buffer.from('{"alg":"none"}').toString("base64url")}.${body}.`)).toBeNull();
  });
  it("recusa e-mail não confirmado e login antigo", async () => {
    expect(await read(await sign({ email_verified: false }))).toBeNull();
    expect(await read(await sign({ auth_time: now() - 3600 }))).toBeNull();
  });
});
