import { notFound } from "next/navigation";
import { requirePlayer } from "@/lib/auth";
import { cryptInfo } from "@/lib/cardInfo";
import { playerDecks } from "@/lib/queries";
import { PrintButton } from "./PrintButton";

/** Folha de proxies: as cartas da versão atual em tamanho real (63 × 88 mm), prontas para imprimir. */
export default async function ProxiesPage({ searchParams }: { searchParams: Promise<{ deck?: string }> }) {
  const player = await requirePlayer();
  const sp = await searchParams;
  const deck = (await playerDecks(player.id)).find((d) => String(d.deck.id) === sp.deck);
  if (!deck) notFound();
  const latest = deck.versions[0];
  const info = await cryptInfo(latest.cards.map((c) => c.id));
  const sorted = [...latest.cards].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "Crypt" ? -1 : 1));
  const copies = sorted.flatMap((c) => Array.from({ length: c.count }, (_, i) => ({ key: `${c.id}-${i}`, name: c.name, img: info.get(c.id)?.img })));
  const missing = sorted.filter((c) => !info.get(c.id)?.img).length;

  return (
    <div className="proxies">
      <div className="proxies-head">
        <div>
          <h1>Proxies · {deck.deck.name}</h1>
          <p className="lb-sub">
            {copies.length} cartas em tamanho real. Imprima em A4 com escala 100% e sem margens extras.
            {missing > 0 && ` ${missing} ${missing === 1 ? "carta ficou" : "cartas ficaram"} sem imagem e sai só com o nome.`}
          </p>
        </div>
        <PrintButton />
      </div>
      <div className="proxies-grid">
        {copies.map((c) =>
          c.img ? <img key={c.key} src={c.img} alt={c.name} /> : <div key={c.key} className="proxy-blank">{c.name}</div>,
        )}
      </div>
    </div>
  );
}
