import { describe, expect, it } from "vitest";
import { allPhrases, clipId, phraseKey, splitSentences } from "./phrases";
import { buildTimeline } from "../meds/timeline";
import { parseBrief } from "../meds/types";

describe("pustaka klip suara", () => {
  it("memecah kalimat tanpa memotong desimal", () => {
    expect(splitSentences("Obat 1 dari 2. Cairan Infus Normal Saline 0.9% 500ml. Minum 1 tablet.")).toEqual(["Obat 1 dari 2.", "Cairan Infus Normal Saline 0.9% 500ml.", "Minum 1 tablet."]);
  });
  it("kunci tidak peka huruf besar/tanda baca ujung; id stabil", () => {
    expect(phraseKey("Minum 1 tablet.")).toBe(phraseKey(" minum  1 TABLET "));
    expect(clipId("Minum 1 tablet.")).toBe(clipId("minum 1 tablet"));
    expect(clipId("Minum 1 tablet.")).not.toBe(clipId("Minum 2 tablet."));
  });
  it("setiap kalimat garis waktu katalog punya frasa yang bisa direkam", () => {
    const keys = new Set(allPhrases().map(phraseKey));
    const b = parseBrief({ items: [{ name: "Paracetamol 500mg Tablet", quantity: 15, unit: "tablet", instructions: "", handling: "NONE", dose: { amount: 1, unit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 5, route: "ORAL" } }] });
    for (const e of buildTimeline(b)) for (const s of splitSentences(e.say)) expect(keys.has(phraseKey(s)), s).toBe(true);
  });
});
