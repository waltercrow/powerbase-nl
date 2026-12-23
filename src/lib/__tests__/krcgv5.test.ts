import { describe, expect, it } from "vitest";
import { cardGroup, parseCardInfo, uniqueCardName } from "../cardInfo";
import { deckLegality, deckText } from "../deckStats";
import { normalizeKrcgDeck } from "../krcg";

// Recortes reais da API do KRCG (formato atual, dezembro de 2026).
const theoAdv = {
  id: 201363, printed_name: "Theo Bell", unicity_suffix: "G2 ADV",
  name_variants: [{ type: "Lexicographical", name: "Theo Bell (G2 ADV)" }],
  url: "https://static.krcg.org/card/theobellg2adv.jpg", types: ["Vampire"], text: "Advanced, Independent: +1 strength.",
  banned: null, clan: "Brujah", advanced: true, capacity: 7, group: "G2", disciplines: ["aus", "dom", "CEL", "POT", "PRE"],
};
const pentex = { id: 100000, printed_name: "Pentex™ Subversion", unicity_suffix: "", cost: { type: "Pool", value: 2 }, group: null, clan: null, banned: null, text: "x" };

describe("KRCG no formato atual", () => {
  it("lê grupo, clã, texto, custo e avançado", () => {
    const i = parseCardInfo(theoAdv);
    expect(i).toMatchObject({ group: "2", clan: "Brujah", capacity: 7, advanced: true, banned: false, uniqueName: "Theo Bell (G2 ADV)" });
    expect(i.text).toContain("Independent");
    expect(parseCardInfo(pentex)).toMatchObject({ poolCost: "2", bloodCost: "", group: "", clan: "" });
  });
  it("continua lendo o formato antigo", () => {
    const i = parseCardInfo({ name: "Arika", group: "2", clans: ["Ventrue"], card_text: "Inner Circle", pool_cost: 1 } as never);
    expect(i).toMatchObject({ group: "2", clan: "Ventrue", text: "Inner Circle", poolCost: "1", uniqueName: "Arika" });
  });
  it("grupo", () => {
    expect(cardGroup("G6")).toBe("6");
    expect(cardGroup("Any")).toBe("ANY");
    expect(cardGroup(4)).toBe("4");
    expect(cardGroup(null)).toBe("");
  });
  it("nome sem ambiguidade", () => {
    expect(uniqueCardName({ printed_name: "Theo Bell", unicity_suffix: "G6" })).toBe("Theo Bell (G6)");
    expect(uniqueCardName({ printed_name: "Arika", unicity_suffix: "" })).toBe("Arika");
  });
  it("a regra dos grupos volta a valer com o grupo G2/G4", () => {
    const cards = [
      { id: 1, name: "A", count: 6, kind: "Crypt" as const, types: [] },
      { id: 2, name: "B", count: 6, kind: "Crypt" as const, types: [] },
      { id: 3, name: "C", count: 60, kind: "Library" as const, types: [] },
    ];
    const info = new Map([[1, parseCardInfo({ group: "G2" })], [2, parseCardInfo({ group: "G4" })], [3, parseCardInfo({})]]);
    expect(deckLegality(cards, info).some((i) => i.text.includes("mistura os grupos 2, 4"))).toBe(true);
  });
  it("importação guarda o sufixo só de quem precisa", () => {
    const d = normalizeKrcgDeck({ cards: [
      { id: 201363, printed_name: "Theo Bell", unicity_suffix: "G2 ADV", count: 1, kind: "Crypt" },
      { id: 200135, printed_name: "Arika", unicity_suffix: "", count: 1, kind: "Crypt" },
    ] });
    expect(d.cards.map((c) => c.name)).toEqual(["Theo Bell (G2 ADV)", "Arika"]);
  });
  it("deck antigo sai com o nome certo na lista em texto", () => {
    const cards = [{ id: 201363, name: "Theo Bell", count: 2, kind: "Crypt" as const, types: ["Vampire"] }];
    const txt = deckText("X", cards, new Map([[201363, parseCardInfo(theoAdv)]]));
    expect(txt).toContain("2x Theo Bell (G2 ADV)  7  :2\n");
  });
});
