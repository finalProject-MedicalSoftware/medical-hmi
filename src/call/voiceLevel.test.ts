import { describe, it, expect } from "vitest";
import { gateVoice, rmsOf, levelStep, HANGOVER_MS, type VoiceGate } from "./voiceLevel";

describe("deteksi bicara (mulut ikut suara perawat)", () => {
  const quiet: VoiceGate = { speaking: false, lastLoudAt: 0 };
  it("suara keras → bicara; jeda singkat antar suku kata tetap bicara; diam lebih lama → berhenti", () => {
    let g = gateVoice(quiet, 0.08, 1000);
    expect(g.speaking).toBe(true);
    g = gateVoice(g, 0.005, 1000 + HANGOVER_MS - 10);
    expect(g.speaking).toBe(true);
    g = gateVoice(g, 0.005, 1000 + HANGOVER_MS + 10);
    expect(g.speaking).toBe(false);
  });
  it("histeresis: desis lemah tidak memulai bicara, tetapi menahan bicara yang sedang berlangsung", () => {
    expect(gateVoice(quiet, 0.025, 0).speaking).toBe(false);
    expect(gateVoice({ speaking: true, lastLoudAt: 0 }, 0.025, 5000).speaking).toBe(true);
  });
  it("RMS dan level meter", () => {
    expect(rmsOf(new Uint8Array(64).fill(128))).toBe(0);
    expect(rmsOf(new Uint8Array([0, 255, 0, 255]))).toBeGreaterThan(0.9);
    expect([0, 0.02, 0.06, 0.5].map(levelStep)).toEqual([0, 1, 3, 5]);
  });
});
