import { describe, it, expect } from "vitest";
import { traySvg } from "./tray3d";

const count = (s: string, needle: string) => s.split(needle).length - 1;

describe("gambar tray 3D", () => {
  it("tepat satu kompartemen berwarna untuk tiap 12 posisi, dengan label yang menyebut letaknya", () => {
    for (const tray of [1, 2]) for (let compartment = 1; compartment <= 6; compartment++) {
      const svg = traySvg({ tray, compartment });
      expect(count(svg, 'class="cup hit"')).toBe(1);
      expect(count(svg, 'class="cup"')).toBe(11);
      expect(count(svg, 'class="med"')).toBe(2);
      expect(svg).toContain(`kompartemen ${compartment} pada tray ${tray} (${tray === 1 ? "atas" : "bawah"})`);
    }
  });
  it("sesudah diambil: kompartemen tetap ditandai, tanpa botol", () => {
    const svg = traySvg({ tray: 1, compartment: 3 }, true);
    expect(count(svg, 'class="cup hit"')).toBe(1);
    expect(count(svg, 'class="med"')).toBe(0);
    expect(svg).toContain("sudah diambil");
  });
});
