import Link from "next/link";
import { deletePost, togglePin, votePost } from "@/app/actions/community";
import { Avatar } from "@/components/Avatar";

export type PostData = {
  id: number;
  playerId: number;
  name: string;
  photo?: number;
  title?: string;
  body: string;
  images: number[];
  pinned: boolean;
  createdAt: Date;
  score?: number;
  myVote?: number;
  replies?: number;
};

const when = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Um post da comunidade: autor, texto, imagens e as ações de quem pode mexer. */
export function Post({ p, me, href, votes, pin }: { p: PostData; me: { id: number; isOrganizer: boolean }; href?: string; votes?: boolean; pin?: boolean }) {
  return (
    <article className={`cm-post${p.pinned ? " pinned" : ""}`} id={`post-${p.id}`}>
      {votes && (
        <div className="cm-votes">
          <form action={votePost}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="value" value="1" />
            <button type="submit" className={p.myVote === 1 ? "on" : undefined} aria-label="Votar a favor">▲</button>
          </form>
          <b>{p.score ?? 0}</b>
          <form action={votePost}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="value" value="-1" />
            <button type="submit" className={p.myVote === -1 ? "on down" : undefined} aria-label="Votar contra">▼</button>
          </form>
        </div>
      )}
      <div className="cm-main">
        <header>
          <Avatar playerId={p.playerId} name={p.name} version={p.photo} size={28} />
          <Link href={`/jogadores/${p.playerId}`}>{p.name}</Link>
          <time>{when(p.createdAt)}</time>
          {p.pinned && <span className="chip gold">Combinado</span>}
        </header>
        {p.title && (href ? <h3><Link href={href}>{p.title}</Link></h3> : <h2>{p.title}</h2>)}
        {p.body && <p className="cm-body">{p.body}</p>}
        {p.images.length > 0 && (
          <div className={`cm-images n${p.images.length}`}>
            {p.images.map((id) => (
              <a key={id} href={`/api/imagens/${id}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/imagens/${id}`} alt="" loading="lazy" />
              </a>
            ))}
          </div>
        )}
        <footer>
          {href && p.replies != null && <Link href={href}>{p.replies} {p.replies === 1 ? "resposta" : "respostas"}</Link>}
          {pin && me.isOrganizer && (
            <form action={togglePin}>
              <input type="hidden" name="id" value={p.id} />
              <button type="submit" className="linklike">{p.pinned ? "Soltar" : "Fixar como combinado"}</button>
            </form>
          )}
          {(p.playerId === me.id || me.isOrganizer) && (
            <form action={deletePost}>
              <input type="hidden" name="id" value={p.id} />
              <button type="submit" className="linklike danger">Apagar</button>
            </form>
          )}
        </footer>
      </div>
    </article>
  );
}
