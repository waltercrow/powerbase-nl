import { saveSettings } from "@/app/actions/settings";
import { ActionForm } from "@/components/ActionForm";
import { requireOrganizer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Configurações · Powerbase NL" };
export const dynamic = "force-dynamic";

/** Configurações gerais do playgroup: o que aparece nas telas de todo mundo. */
export default async function ConfiguracoesPage() {
  await requireOrganizer();
  const settings = await getSettings();
  return (
    <>
      <h1>Configurações</h1>
      <p className="muted">Ajustes que valem para o playgroup inteiro.</p>
      <section className="card cfg">
        <ActionForm action={saveSettings} submitLabel="Salvar configurações">
          <label className="cfg-toggle">
            <input type="checkbox" name="seatingDraw" defaultChecked={settings.seatingDraw === "1"} />
            <span>
              <b>Sorteio de lugares na mesa</b>
              <small>
                Ligado, a tela da mesa ganha o botão &quot;Sortear lugares&quot; e o organizador sorteia as partidas do dia com o d30.
                Desligado, cada mesa é montada à mão: quem senta em cada lugar é escolhido no + do assento.
              </small>
            </span>
          </label>
          <label className="cfg-toggle">
            <input type="checkbox" name="autoPublish" defaultChecked={settings.autoPublish === "1"} />
            <span>
              <b>Pontos no leaderboard ao encerrar a mesa</b>
              <small>
                Ligado, os pontos entram no leaderboard assim que a mesa encerra, e o organizador corrige o VP depois se precisar.
                Desligado, cada mesa espera a validação do organizador. Mesa de torneio sempre espera.
              </small>
            </span>
          </label>
          <label className="cfg-toggle">
            <input type="checkbox" name="retroPlayers" defaultChecked={settings.retroPlayers === "1"} />
            <span>
              <b>Bloco da retrospectiva aberto aos jogadores</b>
              <small>
                Ligado, os jogadores mandam fotos para a Galeria da noite, escrevem o Diário de caçada na mesa, votam nos Prêmios do Sabá e nas Cartas malditas e
                escrevem a Cápsula do tempo. Desligado, só você vê e usa. A retrospectiva em si continua abrindo para todos em 16 de dezembro.
              </small>
            </span>
          </label>
        </ActionForm>
      </section>
    </>
  );
}
