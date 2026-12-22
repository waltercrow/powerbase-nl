import { CommunityTabs } from "@/components/community/Tabs";
import { Post } from "@/components/community/Post";
import { PostForm } from "@/components/community/PostForm";
import { requirePlayer } from "@/lib/auth";
import { decorate, postsOf, repliesOf, unreadWhispers } from "@/lib/communityData";

export const metadata = { title: "Elysium · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Elysium: o mural do grupo. Recados, fotos e os combinados fixados pelo organizador. */
export default async function ElysiumPage() {
  const me = await requirePlayer();
  const rows = await postsOf("mural");
  const [posts, replyRows, unread] = await Promise.all([decorate(rows, me.id), repliesOf(rows.map((r) => r.id)), unreadWhispers(me.id)]);
  const replies = await decorate(replyRows, me.id);
  const ordered = [...posts.filter((p) => p.pinned), ...posts.filter((p) => !p.pinned)];
  return (
    <div className="cm">
      <h1>Elysium</h1>
      <p className="muted">O mural do playgroup: recados, fotos e combinados. Os recados fixados pelo organizador ficam no topo.</p>
      <CommunityTabs on="elysium" unread={unread} />
      <section className="card">
        <PostForm kind="mural" placeholder="Escreva um recado para o grupo" submitLabel="Publicar no mural" />
      </section>
      {ordered.length === 0 && <p className="faint">Nenhum recado ainda. Seja o primeiro.</p>}
      {ordered.map((p) => (
        <div key={p.id} className="cm-thread">
          <Post p={p} me={me} pin />
          <div className="cm-replies">
            {replies.filter((r) => r.parentId === p.id).map((r) => (
              <Post key={r.id} p={r} me={me} />
            ))}
            <details className="cm-reply">
              <summary>Responder</summary>
              <PostForm kind="mural" parentId={p.id} placeholder="Sua resposta" submitLabel="Responder" />
            </details>
          </div>
        </div>
      ))}
    </div>
  );
}
