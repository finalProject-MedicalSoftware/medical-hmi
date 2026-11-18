import { describe, it, expect } from "vitest";
import { WaveDetector } from "./wave";

const feed = (xs: number[], dt = 0.12) => { const d = new WaveDetector(); let hit = false; xs.forEach((x, i) => { hit = d.push(i * dt, x) || hit; }); return hit; };

describe("WaveDetector", () => {
  it("mendeteksi lambaian bolak-balik", () => {
    expect(feed([0.4, 0.5, 0.6, 0.5, 0.4, 0.5, 0.6, 0.5, 0.4, 0.5, 0.6])).toBe(true);
  });
  it("tangan diam atau bergeser satu arah bukan lambaian", () => {
    expect(feed([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])).toBe(false);
    expect(feed([0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8])).toBe(false);
  });
  it("getaran kecil (noise) diabaikan", () => {
    expect(feed([0.5, 0.505, 0.5, 0.505, 0.5, 0.505, 0.5, 0.505])).toBe(false);
  });
});
