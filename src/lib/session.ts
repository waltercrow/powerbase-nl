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

export async function startSession(playerId: number) {
  const token = await signToken({ pid: playerId }, MAX_AGE);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentPlayer(): Promise<Player | null> {
  const payload = await verifyToken<{ pid: number }>((await cookies()).get(COOKIE)?.value);
  if (!payload?.pid) return null;
  const db = await getDb();
  const [player] = await db.select().from(schema.players).where(eq(schema.players.id, payload.pid));
  return player && player.active ? player : null;
}
