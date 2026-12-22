import Link from "next/link";
import { CommunityTabs } from "@/components/community/Tabs";
import { Post } from "@/components/community/Post";
import { PostForm } from "@/components/community/PostForm";
import { requirePlayer } from "@/lib/auth";
import { FORUM_CATEGORIES, categoryLabel } from "@/lib/community";
import { decorate, postsOf, unreadWhispers } from "@/lib/communityData";

export const metadata = { title: "Conclave · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Conclave: o fórum do grupo, por categorias, com votos e imagens. */
export default async function ConclavePage({ searchParams }: { searchParams: Promise<{ cat?: string; ordem?: string }> }) {
  const me = await requirePlayer();
  const sp = await searchParams;
  const cat = FORUM_CATEGORIES.find((c) => c.key === sp.cat)?.key;
  const order = sp.ordem === "novos" ? "novos" : "votados";
  const [rows, unread] = await Promise.all([postsOf("forum", { category: cat }), unreadWhispers(me.id)]);
  const topics = await decorate(rows, me.id);
  if (order === "votados") topics.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.score ?? 0) - (a.score ?? 0) || b.createdAt.getTime() - a.createdAt.getTime());
  const q = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ cat, ordem: order === "novos" ? "novos" : undefined, ...extra })) if (v) p.set(k, v);
    return `/conclave${p.size ? `?${p}` : ""}`;
  };
  return (
    <div className="cm">
      <h1>Conclave</h1>
      <p className="muted">O fórum do playgroup. Abra um tópico, vote nos melhores e responda os outros.</p>
      <CommunityTabs on="conclave" unread={unread} />
      <nav className="cm-cats">
        <Link href={q({ cat: undefined })} className={!cat ? "on" : undefined}>Todas</Link>
        {FORUM_CATEGORIES.map((c) => (
          <Link key={c.key} href={q({ cat: c.key })} className={cat === c.key ? "on" : undefined} title={c.hint}>{c.label}</Link>
        ))}
        <span className="cm-order">
          <Link href={q({ ordem: undefined })} className={order === "votados" ? "on" : undefined}>Mais votados</Link>
          <Link href={q({ ordem: "novos" })} className={order === "novos" ? "on" : undefined}>Novos</Link>
        </span>
      </nav>
      <details className="card cm-new">
        <summary>Abrir um tópico</summary>
        <PostForm kind="forum" categories={FORUM_CATEGORIES} defaultCategory={cat} placeholder="Escreva o tópico" submitLabel="Publicar tópico" />
      </details>
      {topics.length === 0 && <p className="faint">Nenhum tópico {cat ? `em ${categoryLabel(cat)}` : ""} ainda.</p>}
      {topics.map((t) => (
        <div key={t.id} className="cm-topic">
          <span className="chip">{categoryLabel(t.category)}</span>
          <Post p={{ ...t, body: t.body.length > 280 ? `${t.body.slice(0, 280)}…` : t.body }} me={me} href={`/conclave/${t.id}`} votes pin />
        </div>
      ))}
    </div>
  );
}
