import "server-only";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Player } from "@/db/schema";
import { sessionSecret } from "./env";

const COOKIE = "pb_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function key() {
  return new TextEncoder().encode(sessionSecret());
}

export async function signToken(payload: Record<string, unknown>, maxAgeSeconds: number) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(key());
}

export async function verifyToken<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as T;
  } catch {
    return null;
  }
}

/** Abre a sessão. Com `remember`, o aparelho fica lembrado por 90 dias; sem, por 30. */
export async function startSession(playerId: number, remember = false) {
  const db = await getDb();
  const [p] = await db
    .select({ sv: schema.players.sessionVersion, deletion: schema.players.deletionRequestedAt })
    .from(schema.players)
    .where(eq(schema.players.id, playerId));
  // Entrar de novo durante o prazo cancela o pedido de exclusão da conta.
  if (p?.deletion) {
    await db.update(schema.players).set({ deletionRequestedAt: null }).where(eq(schema.players.id, playerId));
    await db.insert(schema.notifications).values({
      playerId,
      text: "Você entrou de novo, então o pedido de exclusão da sua conta foi cancelado.",
      href: "/minha-conta#dados",
    });
  }
  const maxAge = remember ? MAX_AGE * 3 : MAX_AGE;
  const token = await signToken({ pid: playerId, sv: p?.sv ?? 0 }, maxAge);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

const DEVICE = "pb_device";
const DEVICE_AGE = 60 * 60 * 24 * 180;

/** Lembra que esta pessoa já provou quem é neste aparelho. Sair de todos os aparelhos cancela. */
export async function trustDevice(player: Pick<Player, "id" | "sessionVersion">) {
  (await cookies()).set(DEVICE, await signToken({ dev: player.id, sv: player.sessionVersion }, DEVICE_AGE), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_AGE,
  });
}

export async function deviceTrusted(player: Pick<Player, "id" | "sessionVersion">) {
  const saved = await verifyToken<{ dev?: number; sv?: number }>((await cookies()).get(DEVICE)?.value);
  return saved?.dev === player.id && saved.sv === player.sessionVersion;
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** Há quantos segundos este aparelho provou quem é (login ou confirmação com a chave de acesso). */
export async function sessionAge(): Promise<number> {
  const payload = await verifyToken<{ pid?: number; iat?: number }>((await cookies()).get(COOKIE)?.value);
  return payload?.pid && payload.iat ? Math.floor(Date.now() / 1000) - payload.iat : Infinity;
}

export async function currentPlayer(): Promise<Player | null> {
  const payload = await verifyToken<{ pid: number; sv?: number }>((await cookies()).get(COOKIE)?.value);
  if (!payload?.pid) return null;
  const db = await getDb();
  const [player] = await db.select().from(schema.players).where(eq(schema.players.id, payload.pid));
  if (!player || !player.active) return null;
  // "Sair de todos os aparelhos" aumenta a versão; sessões antigas deixam de valer.
  return (payload.sv ?? 0) === player.sessionVersion ? player : null;
}
