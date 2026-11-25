import { describe, it, expect } from "vitest";
import { buildQuiz } from "./quiz";
import { parseBrief } from "./types";

describe("teach-back", () => {
  it("tanpa obat berdosis: tidak ada pertanyaan", () => {
    expect(buildQuiz(null)).toBeNull();
    expect(buildQuiz(parseBrief({ items: [{ name: "Salep", dose: null }] }))).toBeNull();
  });
  it("satu jawaban benar di antara 3 pilihan unik, sesuai resep", () => {
    const q = buildQuiz(parseBrief({ items: [{ name: "Paracetamol 500 mg", dose: { amount: 1, unit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL" } }] }))!;
    expect(q.options).toHaveLength(3);
    expect(new Set(q.options).size).toBe(3);
    expect(["3 kali", "Sesudah makan"]).toContain(q.options[q.answer]);
    expect(q.say).toContain(q.question);
  });
  it("obat suntik dilewati (diberikan perawat)", () => {
    const q = buildQuiz(parseBrief({ items: [
      { name: "Insulin", dose: { amount: 1, unit: "vial", timesPerDay: 3, route: "INJECTION" } },
      { name: "Vitamin C", dose: { amount: 1, unit: "tablet", timesPerDay: 1 } },
    ] }))!;
    expect(q.itemName).toBe("Vitamin C");
  });
});
