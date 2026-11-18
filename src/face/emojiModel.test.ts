import { describe, it, expect } from "vitest";
import { EMOJI_PARAMS } from "./emojiModel";
import { EXPRESSION_NAMES } from "./expressions";

describe("model emoji", () => {
  it("setiap ekspresi punya parameter emoji yang dapat digambar", () => {
    for (const n of EXPRESSION_NAMES) {
      const p = EMOJI_PARAMS[n];
      expect(p).toBeDefined();
      expect(p.eyeH).toBeGreaterThan(0);
      expect(p.lidTop).toBeGreaterThanOrEqual(0);
      expect(p.lidTop).toBeLessThanOrEqual(1);
    }
  });
  it("senang tersenyum, sedih cemberut", () => {
    expect(EMOJI_PARAMS.happy.mouthCurve).toBeGreaterThan(0);
    expect(EMOJI_PARAMS.sad.mouthCurve).toBeLessThan(0);
  });
});
