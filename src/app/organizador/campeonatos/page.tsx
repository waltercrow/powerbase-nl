import Link from "next/link";
import { copySeason, deleteChampionship, saveChampionship } from "@/app/actions/championships";
import { ActionForm } from "@/components/ActionForm";
import { VeknGuide } from "@/components/VeknGuide";
import { getDb, schema } from "@/db";
import { requireOrganizer } from "@/lib/auth";
import { KINDS, championshipYears, championshipsOf, type Championship } from "@/lib/championships";
import { MONTHS, capitalize, shortDate, todayIso } from "@/lib/dates";

export const metadata = { title: "Campeonatos · Powerbase NL" };
export const dynamic = "force-dynamic";

type Day = { id: number; date: string; kind: string; tournamentName: string };

function Fields({ c, days }: { c?: Championship; days: Day[] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="cp-grid">
        <label>
          Nome
          <input name="name" defaultValue={c?.name ?? ""} required maxLength={80} placeholder="Ex.: Conclave I" />
        </label>
        <label>
          Tipo
          <select name="kind" defaultValue={c?.kind ?? "torneio"}>
            {Object.entries(KINDS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </label>
        <label>
          Mês
          <select name="month" defaultValue={c?.month ?? ""}>
            <option value="">O ano inteiro</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>{capitalize(m)}</option>
            ))}
          </select>
        </label>
        <label>
          Ordem
          <input name="sortOrder" type="number" className="small" defaultValue={c?.sortOrder ?? 0} />
        </label>
      </div>
      <label>
        Descrição
        <input name="description" defaultValue={c?.description ?? ""} maxLength={400} placeholder="Uma linha sobre o evento" />
      </label>
      <div className="cp-grid two">
        <label>
          Espólio do campeão
          <textarea name="winnerPrize" defaultValue={c?.winnerPrize ?? ""} maxLength={300} placeholder="Ex.: troféu e um booster" />
        </label>
        <label>
          Espólio de quem participa
          <textarea name="participantPrize" defaultValue={c?.participantPrize ?? ""} maxLength={300} placeholder="Ex.: uma carta promo para cada jogador" />
        </label>
      </div>
      <label>
        Dia em que aconteceu
        <select name="gameDayId" defaultValue={c?.gameDayId ?? ""}>
          <option value="">Ainda não aconteceu</option>
          {days.map((d) => (
            <option key={d.id} value={d.id}>
              {shortDate(d.date)}
              {d.kind === "torneio" ? ` · torneio ${d.tournamentName}` : " · dia de jogo"}
            </option>
          ))}
        </select>
        <small className="faint">Ligue ao dia de jogo ou torneio para o campeão aparecer na página Campeonatos.</small>
      </label>
    </>
  );
}

/** O organizador monta a temporada: nomes, meses e espólios dos campeonatos. */
export default async function OrgCampeonatosPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  await requireOrganizer();
  const raw = (await searchParams).ano;
  const today = todayIso();
  const thisYear = Number(today.slice(0, 4));
  const years = await championshipYears();
  const year = /^\d{4}$/.test(raw ?? "") ? Number(raw) : (years.find((y) => y >= thisYear) ?? years.at(-1) ?? thisYear + 1);
  const db = await getDb();
  const [list, allDays] = await Promise.all([
    championshipsOf(year),
    db.select({ id: schema.gameDays.id, date: schema.gameDays.date, kind: schema.gameDays.kind, tournamentName: schema.gameDays.tournamentName }).from(schema.gameDays),
  ]);
  const days = allDays.filter((d) => d.date.startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
  const shownYears = [...new Set([...years, year, year + 1])].sort();

  return (
    <>
      <h1>Campeonatos</h1>
      <p className="muted">
        Monte a temporada: os nomes, o mês de cada evento e os espólios do campeão e de quem participa. Tudo aqui aparece para os jogadores em{" "}
        <Link href={`/campeonatos?ano=${year}`}>Campeonatos</Link>. Não coloque valores em dinheiro.
      </p>
      <nav className="cp-years">
        {shownYears.map((y) => (
          <Link key={y} href={`/organizador/campeonatos?ano=${y}`} className={y === year ? "on" : undefined}>
            {y}
          </Link>
        ))}
      </nav>

      {list.length === 0 && (
        <section className="card">
          <p>Nenhum campeonato em {year} ainda.</p>
          {years.filter((y) => y < year).length > 0 && (
            <form action={copySeason} className="row">
              <input type="hidden" name="to" value={year} />
              <label>
                Copiar a estrutura de
                <select name="from" defaultValue={years.filter((y) => y < year).at(-1)}>
                  {years.filter((y) => y < year).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </label>
              <button type="submit">Copiar para {year}</button>
            </form>
          )}
        </section>
      )}

      {list.map((c) => (
        <section key={c.id} className="card cp-edit">
          <h2>
            {c.name} <span className="tn-badge sm">{KINDS[c.kind]?.label ?? c.kind}</span>
          </h2>
          <ActionForm action={saveChampionship} submitLabel="Salvar">
            <Fields c={c} days={days} />
          </ActionForm>
          <details className="cp-del">
            <summary>Apagar este campeonato</summary>
            <form action={deleteChampionship}>
              <input type="hidden" name="id" value={c.id} />
              <button className="danger" type="submit">Apagar {c.name}</button>
            </form>
          </details>
        </section>
      ))}

      <section className="card cp-edit">
        <h2>Novo campeonato em {year}</h2>
        <ActionForm action={saveChampionship} submitLabel="Criar campeonato">
          <input type="hidden" name="year" value={year} />
          <Fields days={days} />
        </ActionForm>
        <VeknGuide />
      </section>
    </>
  );
}
