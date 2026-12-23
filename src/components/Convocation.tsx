import Link from "next/link";
import { setSignupLimit, toggleSignup } from "@/app/actions/signups";
import { signupsOf } from "@/lib/signups";

type Day = { id: number; date: string; signupLimit: number | null };

/** Convocação: inscrição no torneio, com vagas e lista de espera. */
export async function Convocation({ day, me, today, back, compact }: { day: Day; me: { id: number; isOrganizer: boolean } | null; today: string; back?: string; compact?: boolean }) {
  const { confirmed, waiting } = await signupsOf(day.id, day.signupLimit);
  const mine = confirmed.some((s) => s.playerId === me?.id) ? "in" : waiting.some((s) => s.playerId === me?.id) ? "wait" : null;
  const open = day.date >= today;
  const full = day.signupLimit != null && confirmed.length >= day.signupLimit;
  return (
    <section className={`card cv${compact ? " compact" : ""}`}>
      <h3>
        Convocação{" "}
        <small className="faint">
          {confirmed.length} {confirmed.length === 1 ? "inscrito" : "inscritos"}
          {day.signupLimit ? ` de ${day.signupLimit} vagas` : ""}
          {waiting.length ? ` · ${waiting.length} na espera` : ""}
        </small>
      </h3>
      {me && open && (
        <form action={toggleSignup}>
          <input type="hidden" name="gameDayId" value={day.id} />
          {back && <input type="hidden" name="back" value={back} />}
          {mine ? (
            <button type="submit" className="secondary">{mine === "wait" ? "Sair da lista de espera" : "Cancelar minha inscrição"}</button>
          ) : (
            <button type="submit">{full ? "Entrar na lista de espera" : "Me inscrever"}</button>
          )}
          {mine === "in" && <span className="cv-ok">Você está inscrito.</span>}
          {mine === "wait" && <span className="faint"> Você está na lista de espera.</span>}
        </form>
      )}
      {!open && <p className="faint">As inscrições fecharam.</p>}
      {!compact && confirmed.length > 0 && (
        <ol className="cv-list">
          {confirmed.map((s) => (
            <li key={s.playerId}>
              <Link href={`/jogadores/${s.playerId}`}>{s.name}</Link>
              {s.checkedInAt && <span className="cv-ok" title="Check-in feito"> ✓ presente</span>}
            </li>
          ))}
        </ol>
      )}
      {!compact && waiting.length > 0 && (
        <>
          <h4>Lista de espera</h4>
          <ol className="cv-list">
            {waiting.map((s) => (
              <li key={s.playerId}>{s.name}</li>
            ))}
          </ol>
        </>
      )}
      {!compact && me?.isOrganizer && (
        <form action={setSignupLimit} className="row cv-limit">
          <input type="hidden" name="gameDayId" value={day.id} />
          <label>
            Vagas
            <input name="limit" type="number" min={1} max={300} className="small" defaultValue={day.signupLimit ?? ""} placeholder="sem limite" />
          </label>
          <button type="submit" className="secondary">Salvar vagas</button>
        </form>
      )}
    </section>
  );
}
