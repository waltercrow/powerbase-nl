import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Post } from "@/components/community/Post";
import { PostForm } from "@/components/community/PostForm";
import { requirePlayer } from "@/lib/auth";
import { categoryLabel } from "@/lib/community";
import { decorate, repliesOf } from "@/lib/communityData";

export const metadata = { title: "Conclave · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Um tópico do Conclave com as respostas. */
export default async function TopicoPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlayer();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const [row] = await db.select().from(schema.posts).where(and(eq(schema.posts.id, id), eq(schema.posts.kind, "forum"), isNull(schema.posts.parentId)));
  if (!row) notFound();
  const [[topic], replies] = await Promise.all([decorate([row], me.id), repliesOf([id]).then((r) => decorate(r, me.id))]);
  return (
    <div className="cm">
      <p className="muted">
        <Link href="/conclave">Conclave</Link> › <Link href={`/conclave?cat=${topic.category}`}>{categoryLabel(topic.category)}</Link>
      </p>
      <Post p={topic} me={me} votes pin />
      <h3 className="cm-count">{replies.length} {replies.length === 1 ? "resposta" : "respostas"}</h3>
      <div className="cm-replies flat">
        {replies.map((r) => (
          <Post key={r.id} p={r} me={me} votes />
        ))}
      </div>
      <section className="card">
        <PostForm kind="forum" parentId={id} placeholder="Escreva sua resposta" submitLabel="Responder" />
      </section>
    </div>
  );
}
