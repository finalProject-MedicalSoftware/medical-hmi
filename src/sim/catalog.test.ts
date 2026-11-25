import { describe, it, expect } from "vitest";
import { CATALOG, buildBrief, defaultPick } from "./catalog";
import { parseBrief } from "../meds/types";
import { buildSteps } from "../meds/steps";

describe("katalog obat -> BRIEF", () => {
  it("setiap obat katalog menghasilkan BRIEF valid dan langkah animasi", () => {
    for (const c of CATALOG) {
      const brief = parseBrief(buildBrief([defaultPick(c)]));
      expect(brief?.items.length).toBe(1);
      const steps = buildSteps(brief!.items[0]);
      expect(steps.length).toBeGreaterThan(0);
      expect(steps[0].drug).toBe(c.name);
    }
  });
  it("obat dingin dan terkontrol menambah langkah khusus", () => {
    const ins = parseBrief(buildBrief([defaultPick(CATALOG.find((c) => c.code === "MED-INS-100")!)]))!;
    expect(buildSteps(ins.items[0]).some((s) => s.kind === "special")).toBe(true);
  });
});
