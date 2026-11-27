import { describe, expect, it } from "vitest";
import { allPhrases, clipId, phraseKey, splitSentences } from "./phrases";
import { buildTimeline } from "../meds/timeline";
import { parseBrief } from "../meds/types";
import { CATALOG, buildBrief, defaultPick } from "../sim/catalog";

describe("pustaka klip suara", () => {
  it("memecah kalimat tanpa memotong desimal", () => {
    expect(splitSentences("Obat 1 dari 2. Cairan Infus Normal Saline 0.9% 500ml. Minum 1 tablet.")).toEqual(["Obat 1 dari 2.", "Cairan Infus Normal Saline 0.9% 500ml.", "Minum 1 tablet."]);
  });
  it("kunci tidak peka huruf besar/tanda baca ujung; id stabil", () => {
    expect(phraseKey("Minum 1 tablet.")).toBe(phraseKey(" minum  1 TABLET "));
    expect(clipId("Minum 1 tablet.")).toBe(clipId("minum 1 tablet"));
    expect(clipId("Minum 1 tablet.")).not.toBe(clipId("Minum 2 tablet."));
  });
  it("semua ucapan presentasi untuk obat katalog + variasi simulator punya frasa rekaman", () => {
    const keys = new Set(allPhrases().map(phraseKey));
    const picks = CATALOG.flatMap((c) => [
      defaultPick(c),
      ...[0.5, 1, 1.5, 2, 3, 4].map((amount) => ({ ...defaultPick(c), amount })),
      ...[1, 2, 3, 4, 5, 6].map((timesPerDay) => ({ ...defaultPick(c), timesPerDay })),
      ...(["BEFORE_MEAL", "AFTER_MEAL", "WITH_MEAL", "ANYTIME"] as const).map((mealTiming) => ({ ...defaultPick(c), mealTiming })),
      ...[null, 3, 5, 7, 10, 14, 21].map((durationDays) => ({ ...defaultPick(c), durationDays })),
    ]);
    for (let i = 0; i < picks.length; i += 3) {
      const brief = { ...buildBrief(picks.slice(i, i + 3)), patient: { mrnHash: "a".repeat(64), initials: "B.S.", allergies: ["Amoxicillin"] }, scheduleUrl: "https://simrs.test/j" };
      const b = parseBrief(brief);
      for (const e of buildTimeline(b)) for (const s of splitSentences(e.say)) expect(keys.has(phraseKey(s)), s).toBe(true);
    }
    // resep lama tanpa dosis: teks bebas hanya di layar
    for (const e of buildTimeline(parseBrief({ items: [{ name: "Paracetamol 500mg Tablet", instructions: "Oles tipis 2 kali sehari", dose: null }] })))
      for (const s of splitSentences(e.say)) expect(keys.has(phraseKey(s)), s).toBe(true);
  });
  it("daftar rekaman tanpa duplikat / kalimat kosong, cukup pendek untuk ElevenLabs", () => {
    const all = allPhrases();
    expect(new Set(all.map(phraseKey)).size).toBe(all.length);
    expect(all.every((p) => p.trim().length > 0)).toBe(true);
    expect(all.length).toBeLessThan(250);
  });
});
