import { describe, expect, it } from "vitest";
import { anarchCost, baseName, canMerge, fx, isAnarch, isOutOfTurn, isTitled, isTrifle, isUnique, kindOf } from "../simRules";
import { CARDS } from "./simRules.fixtures";

describe("simRules", () => {
  it("separa o que vai para as cinzas, para a mesa e para baixo do vampiro", () => {
    expect(kindOf(CARDS["Blood Doll"])).toBe("masterOn");
    expect(kindOf(CARDS["Vessel"])).toBe("masterOn");
    expect(kindOf(CARDS["Villein"])).toBe("masterOn");
    expect(kindOf(CARDS["The Parthenon"])).toBe("perm");
    expect(kindOf(CARDS["Information Highway"])).toBe("perm");
    expect(kindOf(CARDS["Fragment of the Book of Nod"])).toBe("perm");
    expect(kindOf(CARDS["Effective Management"])).toBe("master");
    expect(kindOf(CARDS["Heart of Nizchetus"])).toBe("equip");
    expect(kindOf(CARDS["Aaron Fletcher, Silent Investor"])).toBe("ally");
    expect(kindOf(CARDS["Govern the Unaligned"])).toBe("action");
  });

  it("reconhece os efeitos das cartas pedidas", () => {
    expect(fx.drawThenBottom(CARDS["Heart of Nizchetus"])).toBe(3);
    expect(fx.holdsTop(CARDS["Shilmulo Tarot"])).toBe(2);
    expect(fx.feedsOnUnlock(CARDS["Shilmulo Tarot"])).toBe(true);
    expect(fx.drawsFromHeld(CARDS["Shilmulo Tarot"])).toBe(true);
    expect(CARDS["Shilmulo Tarot"].clan).toBe("Ravnos");
    expect(fx.extraMaster(CARDS["The Parthenon"])).toBe(true);
    expect(fx.bloodPoolPhase(CARDS["Blood Doll"])).toBe(1);
    expect(fx.bloodPoolPhase(CARDS["Vessel"])).toBe(0);
    expect(fx.bloodToPool(CARDS["Villein"])).toBe(5);
    expect(fx.stashesEquipment(CARDS["Aaron Fletcher, Silent Investor"])).toBe(3);
    expect(fx.transfers(CARDS["Information Highway"])).toBe(2);
    expect(fx.handSize(CARDS["Monastery of Shadows"])).toBe(1);
    expect(fx.handSize(CARDS["Dreams of the Sphinx"])).toBe(0);
    expect(fx.lockDraw(CARDS["Fragment of the Book of Nod"])).toBe(2);
    expect(fx.cryptToUncontrolled(CARDS["Effective Management"])).toBe(true);
    expect(fx.tribute(CARDS["Tribute to the Master"])).toBe(true);
    expect(isTrifle(CARDS["Vessel"])).toBe(true);
    expect(isTrifle(CARDS["Blood Doll"])).toBe(false);
    expect(isOutOfTurn(CARDS["Sudden Reversal"])).toBe(true);
    expect(isUnique(CARDS["The Parthenon"])).toBe(true);
    expect(isUnique(CARDS["Aaron Fletcher, Silent Investor"])).toBe(true);
    expect(isUnique(CARDS["Blood Doll"])).toBe(false);
  });

  it("mescla só a versão avançada com a base do mesmo vampiro", () => {
    expect(baseName("Theo Bell (G2 ADV)")).toBe("Theo Bell (G2)");
    expect(canMerge({ name: "Theo Bell (G2)" }, { name: "Theo Bell (G2 ADV)" })).toBe(true);
    expect(canMerge({ name: "Theo Bell (G2 ADV)" }, { name: "Theo Bell (G2)" })).toBe(true);
    expect(canMerge({ name: "Theo Bell (G6)" }, { name: "Theo Bell (G2 ADV)" })).toBe(false);
    expect(canMerge({ name: "Kemintiri (ADV)" }, { name: "Kemintiri" })).toBe(true);
    expect(canMerge({ name: "Theo Bell (G2)" }, { name: "Theo Bell (G2)" })).toBe(false);
    // O deck guarda o nome impresso: "Theo Bell" nas duas versões. Quem diz qual é avançado é o KRCG.
    expect(canMerge({ name: "Theo Bell", group: "2" }, { name: "Theo Bell", group: "2", adv: true })).toBe(true);
    expect(canMerge({ name: "Theo Bell", group: "6" }, { name: "Theo Bell", group: "2", adv: true })).toBe(false);
    expect(canMerge({ name: "Theo Bell", group: "2" }, { name: "Theo Bell", group: "2" })).toBe(false);
  });

  it("sabe quem pode virar anarch e quanto custa", () => {
    expect(isAnarch({ name: "Theo Bell (G6)", text: "Anarch: Theo can enter combat" })).toBe(true);
    expect(isAnarch({ name: "X", text: "Advanced, Independent: +1 strength." })).toBe(false);
    expect(isTitled({ name: "Jaroslav", text: "Camarilla Brujah Justicar: Jaroslav inflicts" })).toBe(true);
    expect(isTitled({ name: "Smudge", text: "Camarilla: After Smudge" })).toBe(false);
    expect(anarchCost(false)).toBe(2);
    expect(anarchCost(true)).toBe(1);
  });
});
