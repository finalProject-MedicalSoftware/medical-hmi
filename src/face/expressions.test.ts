import { describe, it, expect } from "vitest";
import { EXPRESSIONS, EXPRESSION_NAMES, EMOJI } from "./expressions";

describe("model ekspresi", () => {
  it("setiap nama punya parameter dan deskripsi emoji", () => {
    expect(EXPRESSION_NAMES.length).toBeGreaterThanOrEqual(17);
    for (const n of EXPRESSION_NAMES) {
      expect(EXPRESSIONS[n]).toBeDefined();
      expect(EMOJI[n]).toBeTruthy();
    }
  });
  it("parameter berada pada rentang yang dapat digambar", () => {
    for (const n of EXPRESSION_NAMES) {
      const p = EXPRESSIONS[n];
      expect(p.eyeW).toBeGreaterThan(0);
      expect(p.eyeH).toBeGreaterThan(0);
      for (const v of [p.lidTop, p.lidBottom]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
  it("tidur menutup mata; senang tersenyum, sedih cemberut", () => {
    expect(EXPRESSIONS.sleeping.lidTop).toBeGreaterThanOrEqual(0.9);
    expect(EXPRESSIONS.happy.mouthCurve).toBeGreaterThan(0);
    expect(EXPRESSIONS.sad.mouthCurve).toBeLessThan(0);
  });
});
