import { describe, expect, it, vi } from "vitest";
import { deckHash, deckWarnings, detectSource, DeckImportError, importDeck } from "../krcg";

// Resposta real do KRCG (POST /vdb com https://vdb.im/decks/b798e734f), reduzida.
const krcgDeck = {
  name: "First Blood Tremere",
  author: "BCP",
  cards: [
    { id: 200025, printed_name: "Aidan Lyle", count: 2, kind: "Crypt", types: ["Vampire"] },
    { id: 100845, printed_name: "Govern the Unaligned", count: 12, kind: "Library", types: ["Action"] },
  ],
};

describe("detectSource", () => {
  it("reconhece as origens", () => {
    expect(detectSource("https://vdb.im/decks/b798e734f").source).toBe("vdb");
    expect(detectSource("https://amaranth.vtes.co.nz/#deck/abc").source).toBe("amaranth");
    expect(detectSource("https://vtesdecks.com/deck/123").source).toBe("vtesdecks");
    expect(detectSource("Crypt (12)\n2x Aidan Lyle").source).toBe("texto");
  });
  it("recusa link desconhecido", () => {
    expect(() => detectSource("https://example.com/deck")).toThrow(DeckImportError);
  });
});

describe("importDeck", () => {
  it("chama /vdb com o link e normaliza", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(krcgDeck), { status: 200 }));
    const deck = await importDeck("https://vdb.im/decks/b798e734f", { baseUrl: "https://krcg.test", fetchImpl });
    expect(fetchImpl).toHaveBeenCalledWith("https://krcg.test/vdb", expect.objectContaining({ method: "POST" }));
    expect(deck).toMatchObject({ name: "First Blood Tremere", source: "vdb", sourceUrl: "https://vdb.im/decks/b798e734f" });
    expect(deck.cards[0]).toEqual({ id: 200025, name: "Aidan Lyle", count: 2, kind: "Crypt", types: ["Vampire"] });
  });

  it("texto vai para /convert/json como text/plain", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("text/plain");
      return new Response(JSON.stringify(krcgDeck), { status: 200 });
    });
    await importDeck("Crypt (2)\n2x Aidan Lyle", { baseUrl: "https://krcg.test", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl.mock.calls[0][0]).toBe("https://krcg.test/convert/json");
  });

  it("404 vira mensagem amigável", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 404 }));
    await expect(importDeck("https://vdb.im/decks/x", { fetchImpl })).rejects.toThrow(/não encontrou/);
  });
});

describe("deckHash e avisos", () => {
  it("hash independe da ordem", () => {
    const a = [{ id: 1, name: "a", count: 2, kind: "Crypt" as const, types: [] }, { id: 2, name: "b", count: 1, kind: "Library" as const, types: [] }];
    expect(deckHash(a)).toBe(deckHash([...a].reverse()));
  });
  it("avisa cripta e biblioteca fora do padrão", () => {
    expect(deckWarnings([{ id: 1, name: "a", count: 2, kind: "Crypt", types: [] }])).toHaveLength(2);
  });
});
