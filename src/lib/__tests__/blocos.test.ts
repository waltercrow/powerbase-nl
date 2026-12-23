import { describe, expect, it, vi } from "vitest";
import { archonEvents, stableUid } from "../archon";
import { missingCards, parseCardList } from "../collection";
import { lackeyText } from "../deckStats";
import { parseRulings } from "../grimoire";
import { mainClan, tournamentMeta, type TDeck } from "../tournamentMeta";

vi.mock("server-only", () => ({}));

describe("coleção", () => {
  it("lê a lista colada e soma repetidas", () => {
    const m = parseCardList("4x Govern the Unaligned\n2 Dominate Kine\nCrypt (12)\n1x Govern the Unaligned\n\tlixo");
    expect(m.get("Govern the Unaligned")).toBe(5);
    expect(m.get("Dominate Kine")).toBe(2);
    expect(m.size).toBe(2);
  });
  it("calcula o que falta sem diferenciar acentos", () => {
    const miss = missingCards([{ name: "Govern the Unaligned", count: 6 }, { name: "Anarch Troublemaker", count: 2 }], new Map([["govern the unaligned", 4], ["Anarch Troublemaker", 3]]));
    expect(miss).toEqual([{ name: "Govern the Unaligned", need: 2 }]);
  });
});

describe("Archon", () => {
  it("gera id estável e eventos por rodada", () => {
    expect(stableUid("player", 1, 2)).toBe(stableUid("player", 1, 2));
    const { events } = archonEvents({
      dayId: 1, name: "T", veknEventId: "", date: "2026-12-01",
      players: [1, 2, 3, 4].map((id) => ({ id, name: `P${id}`, veknId: String(id) })),
      seats: [1, 2, 3, 4].map((p, i) => ({ round: 1, tableNumber: 1, seat: i + 1, playerId: p, vp: i === 0 ? 3 : 0.5 })),
      finalRound: null, drops: [{ round: 1, playerId: 4 }], decks: new Map([[1, "deck"]]), seeds: [],
    });
    const types = events.map((e) => e.type);
    expect(types.filter((t) => t === "REGISTER")).toHaveLength(4);
    expect(types).toContain("OPEN_CHECKIN");
    expect(types).toContain("ROUND_START");
    expect(types.filter((t) => t === "SET_RESULT")).toHaveLength(4);
    expect(types.at(-1)).toBe("DROP");
    expect(types).not.toContain("FINISH_TOURNAMENT");
  });
});

describe("exportação e rulings", () => {
  it("monta o arquivo do Lackey com a cripta no fim", () => {
    const txt = lackeyText([{ id: 1, name: "Arika", count: 2, kind: "Crypt", types: [] }, { id: 2, name: "Dominate", count: 3, kind: "Library", types: ["Action"] }]);
    expect(txt).toBe("3\tDominate\nCrypt:\n2\tArika\n");
  });
  it("lê rulings nos dois formatos do KRCG", () => {
    expect(parseRulings([{ text: "Pode ser usado.", references: [{ text: "[LSJ 2004]", url: "https://x.y" }] }])).toEqual([{ text: "Pode ser usado.", refs: [{ label: "[LSJ 2004]", url: "https://x.y" }] }]);
    expect(parseRulings({ text: ["Não pode. [ANK 2020]"], links: { "[ANK 2020]": "http://inseguro" } })[0].refs[0].url).toBe("");
    expect(parseRulings(undefined)).toEqual([]);
  });
});

describe("meta do torneio", () => {
  it("conta clãs, arquétipos e cartas", () => {
    const d = (playerId: number, clanCard: number, arch: string): TDeck => ({ playerId, deckId: playerId, versionId: playerId, name: "", archetype: arch, isPrivate: false, cards: [{ id: clanCard, name: "V", count: 12, kind: "Crypt", types: [] }, { id: 9, name: "Dominate", count: 5, kind: "Library", types: [] }] });
    const clanOf = (id: number) => (id === 1 ? "Ventrue" : "Tremere");
    const m = tournamentMeta([d(1, 1, "Bleed"), d(2, 1, "Bleed"), d(3, 2, "Wall")], clanOf);
    expect(m.clans[0]).toEqual({ label: "Ventrue", decks: 2 });
    expect(m.cards[0]).toEqual({ label: "Dominate", decks: 3 });
    expect(mainClan([], clanOf)).toBe("");
  });
});
