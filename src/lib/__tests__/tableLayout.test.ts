import { describe, expect, it } from "vitest";
import { LANDSCAPE, PORTRAIT, gridShape, seatSpot } from "../tableLayout";

describe("seatSpot", () => {
  for (const [name, box] of [["deitada", LANDSCAPE], ["em pé", PORTRAIT]] as const) {
    it(`mesa ${name}: 1º em cima, sentido horário, espelhada e sem encostar`, () => {
      for (let n = 2; n <= 8; n++) {
        const s = Array.from({ length: n }, (_, i) => seatSpot(i, n, box));
        expect(s[0]).toEqual({ x: 0, y: -box.h / 2 });
        if (n > 2) expect(s[1].x).toBeGreaterThan(0);
        for (let i = 1; i < n; i++) {
          expect(s[n - i].x).toBeCloseTo(-s[i].x, 1);
          expect(s[n - i].y).toBeCloseTo(s[i].y, 1);
          expect(Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y)).toBeGreaterThan(20);
        }
        for (const p of s) {
          expect(Math.abs(p.x)).toBeLessThanOrEqual(box.w / 2);
          expect(Math.abs(p.y)).toBeLessThanOrEqual(box.h / 2);
        }
      }
    });
  }
});

describe("gridShape", () => {
  it("todas as mesas cabem na grade", () => {
    for (let n = 1; n <= 12; n++) expect(gridShape(n)["--cols"] * gridShape(n)["--rows"]).toBeGreaterThanOrEqual(n);
  });
});
