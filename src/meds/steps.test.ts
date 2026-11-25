import { describe, it, expect } from "vitest";
import { buildSteps, formatAmount, totalMs } from "./steps";
import { parseBrief, type BriefItem } from "./types";

const item = (over: Partial<BriefItem> = {}): BriefItem => ({
  name: "Paracetamol", quantity: 10, unit: "tablet", instructions: "Minum 1 tablet", handling: "NONE",
  dose: { amount: 0.5, unit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 5, route: "ORAL", note: "bila demam" }, ...over,
});

describe("langkah animasi", () => {
  it("lengkap: apa, berapa kali, makan, lama, catatan", () => {
    expect(buildSteps(item()).map((s) => [s.kind, s.caption])).toEqual([
      ["what", "Minum 1/2 tablet"], ["times", "3 kali sehari"], ["meal", "Sesudah makan"], ["duration", "Selama 5 hari"], ["note", "bila demam"],
    ]);
  });
  it("resep lama tanpa dose: satu langkah teks", () => {
    const s = buildSteps(item({ dose: null }));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ kind: "text", caption: "Minum 1 tablet" });
  });
  it("suntik: 'disuntik perawat' + jadwal dari resep; obat khusus menambah peringatan", () => {
    const inj = buildSteps(item({ handling: "COLD_CHAIN", dose: { amount: 1, unit: "ampul", timesPerDay: 1, mealTiming: "ANYTIME", durationDays: null, route: "INJECTION", note: null } }));
    expect(inj.map((s) => s.kind)).toEqual(["what", "times", "special"]);
    expect(inj[0].caption).toBe("Disuntik perawat");
  });
  it("tanpa waktu makan/lama dilewati; total waktu positif", () => {
    const s = buildSteps(item({ dose: { amount: 1, unit: "kapsul", timesPerDay: 1, mealTiming: "ANYTIME", durationDays: null, route: "ORAL", note: null } }));
    expect(s.map((x) => x.kind)).toEqual(["what", "times"]);
    expect(totalMs(s)).toBeGreaterThan(0);
  });
  it("pecahan", () => {
    expect([formatAmount(1), formatAmount(0.5), formatAmount(1.5), formatAmount(2.75), formatAmount(1.2)]).toEqual(["1", "1/2", "1 1/2", "2 3/4", "1,2"]);
  });
});

describe("parseBrief", () => {
  it("menerima items[] kontrak SIMRS dan membuang item rusak", () => {
    const b = parseBrief({ sequence: 2, items: [{ name: "A", quantity: 3, unit: "tablet", instructions: "x", dose: { amount: 1, unit: "tablet", timesPerDay: 2 }, handling: "COLD_CHAIN" }, { name: "" }, 5, null] });
    expect(b?.sequence).toBe(2);
    expect(b?.items).toHaveLength(1);
    expect(b?.items[0].dose?.mealTiming).toBe("ANYTIME");
    expect(b?.items[0].handling).toBe("COLD_CHAIN");
  });
  it("tanpa item valid atau bentuk salah = null", () => {
    for (const bad of [null, undefined, 1, {}, { items: [] }, { items: [{ name: " " }] }]) expect(parseBrief(bad)).toBeNull();
  });
  it("dose rusak jatuh ke null (pakai teks)", () => {
    expect(parseBrief({ items: [{ name: "A", dose: { amount: 0, timesPerDay: 1, unit: "x" } }] })?.items[0].dose).toBeNull();
  });
});
