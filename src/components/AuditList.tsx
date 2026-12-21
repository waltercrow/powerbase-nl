import Link from "next/link";

export type AuditRow = { id: number; at: Date; actorName: string | null; summary: string; dayDate: string | null; gameDayId: number | null };

const when = (d: Date) =>
  d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Lista do registro de ações: quando, quem e o quê. */
export function AuditList({ rows, showDay = true }: { rows: AuditRow[]; showDay?: boolean }) {
  if (!rows.length) return <p className="faint">Nada registrado ainda.</p>;
  return (
    <ol className="au-list">
      {rows.map((r) => (
        <li key={r.id}>
          <time dateTime={r.at.toISOString()}>{when(r.at)}</time>
          <span>
            <b>{r.actorName ?? "Site"}</b> {r.summary}
            {showDay && r.gameDayId && r.dayDate && (
              <Link href={`/organizador/dias/${r.gameDayId}`} className="au-day">
                {r.dayDate.split("-").reverse().join("/")}
              </Link>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
