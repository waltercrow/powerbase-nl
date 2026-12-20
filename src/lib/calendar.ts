// Calendário de jogos: votos de disponibilidade, quórum e links de agenda.

/** A partir de quantos disponíveis o dia ganha o selo de quórum. */
export const QUORUM = 4;
/** Duração estimada de um dia de jogo, para a agenda. */
export const EVENT_HOURS = 4;

export type CalendarEvent = { id: number; date: string; startTime: string; location: string; notes: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** Grade do mês: semanas de domingo a sábado, com null nos dias de fora do mês. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/** Início e fim do evento em UTC (o playgroup fica em UTC-3, sem horário de verão). */
function utcRange(ev: CalendarEvent): { start: string; end: string } | null {
  if (!/^\d{2}:\d{2}$/.test(ev.startTime)) return null;
  const [h, min] = ev.startTime.split(":").map(Number);
  const start = new Date(`${ev.date}T${pad(h)}:${pad(min)}:00-03:00`);
  const end = new Date(start.getTime() + EVENT_HOURS * 3600_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return { start: fmt(start), end: fmt(end) };
}

const nextDay = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export const EVENT_TITLE = "Powerbase NL · V:TES";

/** Link "adicionar ao Google Agenda" para um dia de jogo. */
export function googleEventUrl(ev: CalendarEvent): string {
  const range = utcRange(ev);
  const dates = range ? `${range.start}/${range.end}` : `${ev.date.replace(/-/g, "")}/${nextDay(ev.date).replace(/-/g, "")}`;
  const params = new URLSearchParams({ action: "TEMPLATE", text: EVENT_TITLE, dates, details: "Dia de jogo do playgroup de V:TES.", location: ev.location });
  return `https://calendar.google.com/calendar/render?${params}`;
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Arquivo iCalendar com os dias de jogo; serve para assinar (Google, Apple, Outlook) ou baixar um evento. */
export function buildIcs(events: CalendarEvent[], host: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Powerbase NL//Calendario//PT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Powerbase NL",
    "X-WR-TIMEZONE:America/Sao_Paulo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
  ];
  for (const ev of events) {
    const range = utcRange(ev);
    lines.push(
      "BEGIN:VEVENT",
      `UID:dia-${ev.id}@${host}`,
      `DTSTAMP:${stamp}`,
      ...(range
        ? [`DTSTART:${range.start}`, `DTEND:${range.end}`]
        : [`DTSTART;VALUE=DATE:${ev.date.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${nextDay(ev.date).replace(/-/g, "")}`]),
      `SUMMARY:${icsText(EVENT_TITLE)}`,
      `DESCRIPTION:${icsText(["Dia de jogo do playgroup de V:TES.", ev.notes].filter(Boolean).join("\n"))}`,
      ...(ev.location ? [`LOCATION:${icsText(ev.location)}`] : []),
      `URL:https://${host}/calendario?dia=${ev.date}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
