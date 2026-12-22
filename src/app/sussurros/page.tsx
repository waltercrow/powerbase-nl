import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { startWhisper } from "@/app/actions/whispers";
import { CommunityTabs } from "@/components/community/Tabs";
import { requirePlayer } from "@/lib/auth";
import { unreadWhispers } from "@/lib/communityData";

export const metadata = { title: "Sussurros · Powerbase NL" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Sussurros: conversas privadas com uma pessoa ou com um grupo. */
export default async function SussurrosPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const me = await requirePlayer();
  const sp = await searchParams;
  const db = await getDb();
  const mine = await db.select().from(schema.chatMembers).where(eq(schema.chatMembers.playerId, me.id));
  const ids = mine.map((m) => m.threadId);
  const [threads, members, players, lastMsgs, unread] = await Promise.all([
    ids.length ? db.select().from(schema.chatThreads).where(inArray(schema.chatThreads.id, ids)).orderBy(desc(schema.chatThreads.lastMessageAt)) : [],
    ids.length ? db.select().from(schema.chatMembers).where(inArray(schema.chatMembers.threadId, ids)) : [],
    db.select({ id: schema.players.id, name: schema.players.name, active: schema.players.active }).from(schema.players).orderBy(schema.players.name),
    ids.length ? db.select().from(schema.chatMessages).where(inArray(schema.chatMessages.threadId, ids)).orderBy(desc(schema.chatMessages.createdAt)) : [],
    unreadWhispers(me.id),
  ]);
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  return (
    <div className="cm">
      <h1>Sussurros</h1>
      <p className="muted">Conversas privadas com outros jogadores, a dois ou em grupo. Só quem está na conversa lê as mensagens.</p>
      <CommunityTabs on="sussurros" unread={unread} />
      <details className="card cm-new" open={threads.length === 0}>
        <summary>Nova conversa</summary>
        <form action={startWhisper} className="ss-new">
          {sp.erro === "ninguem" && <p className="msg error">Escolha pelo menos uma pessoa.</p>}
          <div className="ss-people">
            {players.filter((p) => p.active && p.id !== me.id).map((p) => (
              <label key={p.id}>
                <input type="checkbox" name="players" value={p.id} /> {p.name}
              </label>
            ))}
          </div>
          <label>
            Nome do grupo <small className="faint">(só se escolher mais de uma pessoa)</small>
            <input name="name" maxLength={60} placeholder="Ex.: Mesa de sábado" />
          </label>
          <button type="submit">Começar conversa</button>
        </form>
      </details>
      {threads.length > 0 && (
        <ul className="ss-list">
          {threads.map((t) => {
            const others = members.filter((m) => m.threadId === t.id && m.playerId !== me.id).map((m) => nameOf.get(m.playerId) ?? "?");
            const last = lastMsgs.find((m) => m.threadId === t.id);
            const myRead = mine.find((m) => m.threadId === t.id)?.lastReadAt;
            const isNew = last && last.playerId !== me.id && (!myRead || last.createdAt > myRead);
            return (
              <li key={t.id} className={isNew ? "new" : undefined}>
                <Link href={`/sussurros/${t.id}`}>
                  <b>{t.name || others.join(", ") || "Só você"}</b>
                  {t.name && <small className="faint">{others.join(", ")}</small>}
                  <span>{last ? `${last.playerId === me.id ? "Você" : (nameOf.get(last.playerId ?? 0) ?? "?").split(" ")[0]}: ${last.body.slice(0, 80)}` : "Sem mensagens ainda"}</span>
                  {last && <time>{when(last.createdAt)}</time>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
