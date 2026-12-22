import Link from "next/link";

/** Abas da comunidade: Elysium (mural), Conclave (fórum) e Sussurros (conversas). */
export function CommunityTabs({ on, unread = 0 }: { on: "elysium" | "conclave" | "sussurros"; unread?: number }) {
  return (
    <nav className="cm-tabs">
      <Link href="/elysium" className={on === "elysium" ? "on" : undefined}>Elysium <small>mural</small></Link>
      <Link href="/conclave" className={on === "conclave" ? "on" : undefined}>Conclave <small>fórum</small></Link>
      <Link href="/sussurros" className={on === "sussurros" ? "on" : undefined}>
        Sussurros <small>conversas</small>
        {unread > 0 && <b className="cm-badge">{unread}</b>}
      </Link>
    </nav>
  );
}
