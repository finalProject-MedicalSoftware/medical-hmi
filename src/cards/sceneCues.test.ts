import { describe, it, expect } from "vitest";
import { sceneCues } from "./RecipeStory";
import { CUES } from "../audio/sfx";

describe("sceneCues (bunyi adegan aturan pakai)", () => {
  it("tablet diminum: ambil obat lalu menelan", () => {
    const c = sceneCues("ORAL", false).map(([, q]) => q);
    expect(c).toContain("pillPick");
    expect(c).toContain("swallow");
  });
  it("kunyah berbunyi kunyah, larut berdesis, tetes menetes, hirup menyemprot, oles mengoles", () => {
    expect(sceneCues("CHEW", false).some(([, q]) => q === "chew")).toBe(true);
    expect(sceneCues("DISSOLVE", false).some(([, q]) => q === "fizz")).toBe(true);
    expect(sceneCues("DROPS", false).some(([, q]) => q === "drop")).toBe(true);
    expect(sceneCues("INHALE", false).some(([, q]) => q === "puff")).toBe(true);
    expect(sceneCues("TOPICAL", false).some(([, q]) => q === "rub")).toBe(true);
  });
  it("frame naik berurutan dan semua cue terdaftar", () => {
    for (const r of ["ORAL", "CHEW", "DISSOLVE", "DROPS", "INHALE", "TOPICAL", "INJECTION"] as const) {
      const list = sceneCues(r, false);
      list.forEach(([at, q], i) => { expect(q in CUES).toBe(true); if (i) expect(at).toBeGreaterThanOrEqual(list[i - 1][0]); });
    }
  });
});
