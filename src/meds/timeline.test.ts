import { describe, it, expect } from "vitest";
import { buildTimeline, GREET_MS, DONE_MS, timelineMs } from "./timeline";
import { parseBrief } from "./types";

describe("garis waktu presentasi", () => {
  it("tanpa brief: sapaan lalu selesai (tidak ada data obat)", () => {
    const t = buildTimeline(null);
    expect(t.map((e) => e.kind)).toEqual(["greet", "done"]);
    expect(timelineMs(t)).toBe(GREET_MS + DONE_MS);
  });
  it("dua obat: urutan sapaan, langkah obat 1, langkah obat 2, selesai; penanda 'n dari m'", () => {
    const b = parseBrief({ items: [
      { name: "A", dose: { amount: 1, unit: "tablet", timesPerDay: 2 } },
      { name: "B", instructions: "Oleskan tipis", dose: null },
    ] })!;
    const t = buildTimeline(b);
    expect(t[0].kind).toBe("greet");
    expect(t[t.length - 1].kind).toBe("done");
    const steps = t.filter((e) => e.kind === "step") as Extract<(typeof t)[number], { kind: "step" }>[];
    expect(steps.map((s) => [s.itemIndex, s.itemName, s.itemCount])).toEqual([[0, "A", 2], [0, "A", 2], [1, "B", 2]]);
    expect(steps[2].step.kind).toBe("text");
  });
});
