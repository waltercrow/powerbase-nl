import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { leaveWhisper } from "@/app/actions/whispers";
import { Avatar } from "@/components/Avatar";
import { requirePlayer } from "@/lib/auth";
import { photoVersions } from "@/lib/queries";
import { Refresher } from "../../mesa/[dia]/[partida]/Refresher";
import { WhisperForm } from "./WhisperForm";

export const metadata = { title: "Sussurros · Powerbase NL" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Uma conversa dos Sussurros. Atualiza sozinha a cada poucos segundos. */
export default async function ConversaPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlayer();
  const threadId = Number((await params).id);
  if (!Number.isInteger(threadId)) notFound();
  const db = await getDb();
  const [member] = await db.select().from(schema.chatMembers).where(and(eq(schema.chatMembers.threadId, threadId), eq(schema.chatMembers.playerId, me.id)));
  if (!member) notFound();
  const [[thread], members, messages, players] = await Promise.all([
    db.select().from(schema.chatThreads).where(eq(schema.chatThreads.id, threadId)),
    db.select().from(schema.chatMembers).where(eq(schema.chatMembers.threadId, threadId)),
    db.select().from(schema.chatMessages).where(eq(schema.chatMessages.threadId, threadId)).orderBy(asc(schema.chatMessages.createdAt)).limit(500),
    db.select({ id: schema.players.id, name: schema.players.name }).from(schema.players),
  ]);
  await db.update(schema.chatMembers).set({ lastReadAt: new Date() }).where(and(eq(schema.chatMembers.threadId, threadId), eq(schema.chatMembers.playerId, me.id)));
  const nameOf = new Map(players.map((p) => [p.id, p.name]));
  const photos = await photoVersions(members.map((m) => m.playerId));
  const others = members.filter((m) => m.playerId !== me.id).map((m) => nameOf.get(m.playerId) ?? "?");
  return (
    <div className="cm ss">
      <Refresher every={5000} />
      <p className="muted"><Link href="/sussurros">Sussurros</Link></p>
      <div className="ss-head">
        <h1>{thread.name || others.join(", ")}</h1>
        {thread.name && <p className="muted">{others.join(", ")}</p>}
      </div>
      <ol className="ss-msgs">
        {messages.length === 0 && <li className="faint">Nenhuma mensagem ainda. Diga oi.</li>}
        {messages.map((m) => (
          <li key={m.id} className={m.playerId === me.id ? "me" : undefined}>
            {m.playerId !== me.id && <Avatar playerId={m.playerId ?? 0} name={nameOf.get(m.playerId ?? 0) ?? "?"} version={photos.get(m.playerId ?? 0)} size={28} />}
            <div>
              {m.playerId !== me.id && members.length > 2 && <b>{(nameOf.get(m.playerId ?? 0) ?? "?").split(" ")[0]}</b>}
              <p>{m.body}</p>
              <time>{when(m.createdAt)}</time>
            </div>
          </li>
        ))}
      </ol>
      <WhisperForm threadId={threadId} />
      <form action={leaveWhisper} className="ss-leave">
        <input type="hidden" name="threadId" value={threadId} />
        <button type="submit" className="linklike danger">Sair da conversa</button>
      </form>
    </div>
  );
}
