import Link from "next/link";
import { setResultDeck } from "@/app/actions/decks";
import { ActionForm } from "@/components/ActionForm";
import { requirePlayer } from "@/lib/auth";
import { playerDecks, playerHistory } from "@/lib/queries";

export default async function MeusJogosPage() {
  const player = await requirePlayer();
  const [history, decks] = await Promise.all([playerHistory(player.id), playerDecks(player.id)]);

  return (
    <>
      <h1>Meus jogos</h1>
      <p className="muted">
        O organizador lança mesas, VP e GW. Aqui você informa com qual deck jogou em cada dia.
        {decks.length === 0 && <> Primeiro, <Link href="/meus-decks">importe seu deck</Link>.</>}
      </p>
      {history.length === 0 && <p>Nenhum resultado lançado ainda.</p>}
      {history.map((h) => (
        <div className="card" key={h.resultId}>
          <strong>{h.date.split("-").reverse().join("/")}</strong> {h.location && `· ${h.location}`} · {h.tables} mesa(s) · {h.gw} GW ·{" "}
          {h.vp.toLocaleString("pt-BR")} VP
          <ActionForm action={setResultDeck} submitLabel="Salvar deck">
            <input type="hidden" name="resultId" value={h.resultId} />
            <label>
              Deck jogado
              <select name="deckVersionId" defaultValue={h.deckVersionId ?? ""}>
                <option value="">Não informado</option>
                {decks.map(({ deck, versions }) =>
                  versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {deck.name} · versão {v.version}
                    </option>
                  )),
                )}
              </select>
            </label>
          </ActionForm>
        </div>
      ))}
    </>
  );
}
