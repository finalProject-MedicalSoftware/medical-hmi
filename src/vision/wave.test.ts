import { describe, it, expect } from "vitest";
import { WaveDetector, handInfo, isRaised, type Sensitivity } from "./wave";

const feed = (xs: (number | null)[], dt = 0.12, sens: Sensitivity = "mid", size = 0.1) => {
  const d = new WaveDetector(sens); let hit = false;
  xs.forEach((x, i) => { if (x === null) d.miss(i * dt); else hit = d.push(i * dt, x, size) || hit; });
  return hit;
};

describe("WaveDetector", () => {
  it("mendeteksi lambaian bolak-balik", () => {
    expect(feed([0.4, 0.5, 0.6, 0.5, 0.4, 0.5, 0.6])).toBe(true);
  });
  it("tetap terdeteksi pada fps rendah tablet (5 fps)", () => {
    expect(feed([0.4, 0.55, 0.4, 0.55], 0.2)).toBe(true);
  });
  it("toleran satu-dua bingkai tangan hilang", () => {
    expect(feed([0.4, 0.55, null, 0.4, null, 0.55], 0.15)).toBe(true);
  });
  it("satu gerakan pergi-pulang saja belum lambaian (kepekaan sedang)", () => {
    expect(feed([0.4, 0.55, 0.4], 0.2)).toBe(false);
  });
  it("tangan diam atau bergeser satu arah bukan lambaian", () => {
    expect(feed([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])).toBe(false);
    expect(feed([0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8])).toBe(false);
  });
  it("getaran kecil (noise) diabaikan", () => {
    expect(feed([0.5, 0.505, 0.5, 0.505, 0.5, 0.505, 0.5, 0.505])).toBe(false);
  });
  it("ayunan terlalu lambat (lewat jendela waktu) tidak dihitung", () => {
    expect(feed([0.4, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.4], 0.15)).toBe(false);
  });
  it("kepekaan rendah butuh ayunan lebih banyak", () => {
    expect(feed([0.4, 0.55, 0.4, 0.55], 0.2, "low")).toBe(false);
    expect(feed([0.4, 0.55, 0.4, 0.55, 0.4], 0.2, "low")).toBe(true);
    expect(feed([0.4, 0.55, 0.4, 0.55], 0.2, "high")).toBe(true);
  });
});

describe("handInfo / isRaised", () => {
  // tangan terbuka sederhana: pergelangan di bawah, jari lurus ke atas
  const open = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + ((i % 4) - 1.5) * 0.02, y: i === 0 ? 0.6 : [5, 9, 13, 17].includes(i) ? 0.5 : 0.5 - (i % 4 || 4) * 0.035 }));
  it("mengenali telapak terbuka dan ukurannya", () => {
    const h = handInfo(open);
    expect(h.open).toBe(true);
    expect(h.size).toBeGreaterThan(0.05);
  });
  it("dadah (berporos di pergelangan): ujung jari bergeser jauh walau telapak diam", () => {
    const tilt = (a: number) => open.map((p, i) => (i === 0 ? p : { x: 0.5 + (p.y - 0.6) * -Math.sin(a), y: 0.6 + (p.y - 0.6) * Math.cos(a) }));
    const l = handInfo(tilt(-0.4)), r = handInfo(tilt(0.4));
    expect(Math.abs(l.tx - r.tx)).toBeGreaterThan(Math.abs(l.cx - r.cx) * 1.5);
  });
  it("terangkat bila telapak di atas dagu", () => {
    expect(isRaised(0.4, 0.5)).toBe(true);
    expect(isRaised(0.65, 0.5)).toBe(true); // setinggi bahu
    expect(isRaised(0.85, 0.5)).toBe(false);
    expect(isRaised(0.5)).toBe(true);
  });
});
