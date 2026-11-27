import { describe, it, expect } from "vitest";
import { buildSteps, formatAmount, READ_SCREEN_SAY } from "./steps";
import { parseBrief, type Dose, type MealTiming, type Route } from "./types";

/**
 * Uji kontrak SIMRS <-> HMI. `simrsInstructions` / `simrsFormatAmount` adalah SALINAN logika
 * simrs-dummy/medical-simrs-web/src/lib/dosage.ts (buildInstructions, formatAmount). Bila SIMRS mengubah kalimatnya,
 * perbarui salinan ini dan tes akan menunjukkan di mana animasi/ucapan HMI tidak lagi selaras dengan teks resep.
 */
const MEAL: Record<MealTiming, string> = { ANYTIME: "Kapan saja", BEFORE_MEAL: "Sebelum makan", AFTER_MEAL: "Sesudah makan", WITH_MEAL: "Bersama makan" };
const VERB: Record<Route, string> = { ORAL: "Minum", CHEW: "Kunyah", DISSOLVE: "Larutkan", DROPS: "Teteskan", TOPICAL: "Oleskan", INHALE: "Hirup", INJECTION: "Suntikkan (perawat)" };
const FR: Record<number, string> = { 0.25: "1/4", 0.5: "1/2", 0.75: "3/4" };
function simrsFormatAmount(n: number) {
  const whole = Math.trunc(n), rest = Math.round((n - whole) * 100) / 100;
  if (rest === 0) return String(whole);
  const f = FR[rest];
  if (f) return whole > 0 ? `${whole} ${f}` : f;
  return String(n).replace(".", ",");
}
function simrsInstructions(d: Dose) {
  const parts = [`${VERB[d.route]} ${simrsFormatAmount(d.amount)} ${d.unit}`, `${d.timesPerDay} kali sehari`];
  if (d.mealTiming !== "ANYTIME") parts.push(MEAL[d.mealTiming].toLowerCase());
  if (d.durationDays) parts.push(`selama ${d.durationDays} hari`);
  const note = d.note?.trim();
  return `${parts.join(", ")}.${note ? ` Catatan: ${note}` : ""}`;
}

const ROUTES: Route[] = ["ORAL", "CHEW", "DISSOLVE", "DROPS", "TOPICAL", "INHALE"];
const MEALS: MealTiming[] = ["ANYTIME", "BEFORE_MEAL", "AFTER_MEAL", "WITH_MEAL"];

describe("kontrak SIMRS <-> HMI", () => {
  it("formatAmount sama dengan SIMRS", () => {
    for (const n of [0.25, 0.5, 0.75, 1, 1.5, 2, 2.75, 1.2, 3.3, 10]) expect(formatAmount(n)).toBe(simrsFormatAmount(n));
  });

  it("langkah HMI = kalimat `instructions` SIMRS untuk semua kombinasi dosis", () => {
    for (const route of ROUTES) for (const meal of MEALS) for (const times of [1, 3, 6]) for (const days of [null, 5]) for (const amount of [0.5, 1, 2.5]) {
      const dose: Dose = { amount, unit: "tablet", timesPerDay: times, mealTiming: meal, durationDays: days, route, note: "bila demam" };
      const instructions = simrsInstructions(dose);
      const brief = parseBrief({ items: [{ name: "Obat Uji", quantity: 10, unit: "tablet", instructions, handling: "NONE", dose }] })!;
      const item = brief.items[0];
      const steps = buildSteps(item);
      const spoken = steps.map((s) => s.say).join(" ").toLowerCase();
      const [first, ...rest] = instructions.replace(/\. Catatan:.*$/, "").replace(/\.$/, "").split(", ");

      expect(steps[0].caption.toLowerCase()).toBe(first.toLowerCase());          // "Minum 1/2 tablet"
      expect(steps.find((s) => s.kind === "times")?.caption.toLowerCase()).toBe(rest[0]); // "3 kali sehari"
      const meal2 = steps.find((s) => s.kind === "meal");
      expect(meal2?.caption.toLowerCase()).toBe(meal === "ANYTIME" ? undefined : MEAL[meal].toLowerCase());
      const dur = steps.find((s) => s.kind === "duration");
      expect(dur?.caption.toLowerCase()).toBe(days ? `selama ${days} hari` : undefined);
      expect(steps.some((s) => s.kind === "note" && s.caption === "bila demam")).toBe(true);
      // ucapan memuat semua bagian penting yang tertulis di resep
      for (const part of [first, ...rest]) expect(spoken).toContain(part.toLowerCase());
      // catatan dokter = teks bebas: tampil di layar, robot meminta membaca layar (tidak ada klip suara untuk teks bebas)
      expect(spoken).toContain(READ_SCREEN_SAY.toLowerCase());
    }
  });

  it("suntik: perawat yang memberi, jadwal (kali sehari, waktu makan) tetap sesuai resep SIMRS", () => {
    const dose: Dose = { amount: 1, unit: "vial", timesPerDay: 3, mealTiming: "BEFORE_MEAL", durationDays: null, route: "INJECTION", note: null };
    const steps = buildSteps(parseBrief({ items: [{ name: "Insulin", quantity: 1, unit: "vial", instructions: simrsInstructions(dose), handling: "COLD_CHAIN", dose }] })!.items[0]);
    expect(steps.map((s) => s.kind)).toEqual(["what", "times", "meal", "special"]);
    expect(steps[0].say).toContain("perawat");
    expect(steps[1].caption).toBe("3 kali sehari");
    expect(steps[2].caption).toBe("Sebelum makan");
  });

  it("resep lama tanpa dose: teks `instructions` ditampilkan apa adanya, ucapan meminta membaca layar", () => {
    const text = "Oleskan tipis pada area yang sakit, 2 kali sehari.";
    const steps = buildSteps(parseBrief({ items: [{ name: "Salep", instructions: text, handling: "NONE", dose: null }] })!.items[0]);
    expect(steps[0].caption).toBe(text);
    expect(steps[0].say).toBe(READ_SCREEN_SAY);
  });
});
