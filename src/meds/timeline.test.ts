import { describe, it, expect } from "vitest";
import { buildTimeline, GREET_MS, DONE_MS, timelineMs } from "./timeline";
import { parseBrief } from "./types";

describe("garis waktu presentasi", () => {
  it("tanpa brief: sapaan, jeda tanya, lalu selesai (tidak ada data obat)", () => {
    const t = buildTimeline(null);
    expect(t.map((e) => e.kind)).toEqual(["greet", "ask", "done"]);
    expect(timelineMs(t)).toBeGreaterThanOrEqual(GREET_MS + DONE_MS); // minimal; bertambah bila ucapan lebih panjang
    expect(t.every((e) => e.say.length > 0)).toBe(true);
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
  it("dengan identitas pasien: sapaan → scan gelang → alergi → tanya → obat → cek pemahaman → ringkasan → selesai", () => {
    const b = parseBrief({
      items: [{ name: "A", dose: { amount: 1, unit: "tablet", timesPerDay: 2, mealTiming: "AFTER_MEAL" } }],
      patient: { mrnHash: "a".repeat(64), initials: "B.S.", allergies: ["Amoxicillin"] },
      scheduleUrl: "https://simrs.test/jadwal/D1?t=1.x",
    })!;
    const kinds = buildTimeline(b).map((e) => e.kind);
    expect(kinds).toEqual(["greet", "identify", "allergy", "ask", "step", "step", "step", "summary", "done"]);
    const allergy = buildTimeline(b).find((e) => e.kind === "allergy")!;
    expect(allergy.allergies).toEqual(["Amoxicillin"]); // nama alergi di layar
    expect(allergy.say).not.toContain("Amoxicillin"); // ucapan = kalimat tetap (klip)
  });
  it("BRIEF lama tanpa identitas: tidak ada langkah scan gelang/alergi", () => {
    const kinds = buildTimeline(parseBrief({ items: [{ name: "A", dose: null }] })).map((e) => e.kind);
    expect(kinds).not.toContain("identify");
    expect(kinds).not.toContain("allergy");
    expect(kinds).toContain("summary");
  });
  it("mrnHash rusak diabaikan (tanpa langkah scan)", () => {
    const b = parseBrief({ items: [{ name: "A", dose: null }], patient: { mrnHash: "bukan-hash" } })!;
    expect(b.patient).toBeUndefined();
  });
});
