import { todayIso } from "@/lib/dates";

/** Dias entre hoje e a data (YYYY-MM-DD). */
function daysUntil(date: string) {
  return Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${todayIso()}T12:00:00Z`)) / 86_400_000);
}

/**
 * Roteiro da VEKN para um torneio oficial: o que fazer antes, no dia e depois.
 * Com a data, avisa quando falta menos de 28 dias para o evento.
 */
export function VeknGuide({ date, open = false }: { date?: string; open?: boolean }) {
  const left = date ? daysUntil(date) : null;
  return (
    <details className="card vg" open={open}>
      <summary>Roteiro da VEKN para torneio oficial</summary>
      {left != null && left >= 0 && left < 28 && (
        <p className="error">Faltam {left} {left === 1 ? "dia" : "dias"}. A VEKN pede o pedido de sanção e a divulgação com pelo menos 28 dias de antecedência (regras 8.1 e 8.2). Sem isso, o torneio vale só para a liga.</p>
      )}
      <h4>Antes (28 dias ou mais)</h4>
      <ul>
        <li>Pedir a sanção do evento na VEKN e divulgar data, hora e local no calendário da VEKN (8.1 e 8.2).</li>
        <li>Escolher o nome e a premiação do vencedor e dos participantes. Eles são preenchidos aqui ao criar o torneio.</li>
        <li>Definir quem é o organizador e juiz: ele não joga (1.1). Só com 8 jogadores ou mais dá para usar o Sistema de Vários Juízes, anunciado antes, com 6 juízes em ordem (2.9).</li>
        <li>Anunciar se o torneio é multi-deck e, se for, como fica o deck da final (3.1.5). Sem anúncio, cada um joga com o mesmo deck o torneio todo.</li>
        <li>Anunciar se haverá final. Com menos de 8 jogadores, dá para trocar a final por mais uma rodada (3.1.6).</li>
      </ul>
      <h4>No dia</h4>
      <ul>
        <li>Todo jogador precisa de VEKN ID próprio. O site não publica a rodada se faltar o número de alguém (1.2).</li>
        <li>Deck legal: cripta com 12 cartas ou mais, biblioteca de 60 a 90 e nenhuma carta banida (4.1 e 6.2). Cada um declara o deck na mesa, e o site trava o deck depois da 1ª rodada.</li>
        <li>Pelo menos 3 rodadas contando a final, com no mínimo 2 horas cada (3.1 e 3.1.1).</li>
        <li>Mesas de 5, ou de 4 quando a conta não fecha. Com 6, 7 ou 11 jogadores, alguém fica de fora em cada rodada, revezando, e todos jogam o mesmo número de partidas (3.1.2).</li>
        <li>Lugares sorteados com cartas, de forma imparcial, sem repetir a mesma dupla de predador e presa entre as rodadas (3.1.2).</li>
        <li>Quem chega 15 minutos atrasado ou sai do torneio conta derrota na rodada. Marque em Ausências (3.1.4 e 3.3).</li>
        <li>A vitória (GW) sai da conta: pelo menos 2 VP e mais VP que todos. Quem sai com Withdraw leva ½ VP (3.7).</li>
        <li>Na final, os lugares são escolhidos com cartões a partir do pior classificado, e o juiz sorteia quem começa (3.1.3). Empate na vaga da final se resolve por sorteio: o site já faz isso (3.1).</li>
      </ul>
      <h4>Depois (até 8 dias)</h4>
      <ul>
        <li>Mandar o relatório para a VEKN em até 8 dias. Depois de 30 dias, o resultado pode ser anulado (9). O botão de relatório da VEKN está na página do torneio.</li>
        <li>Guardar o relatório por 1 ano (2.2 e 9).</li>
      </ul>
      <p className="faint">
        Fonte: <a href="https://www.vekn.net/tournament-rules" target="_blank" rel="noreferrer">regras de torneio da VEKN</a>.
      </p>
    </details>
  );
}
