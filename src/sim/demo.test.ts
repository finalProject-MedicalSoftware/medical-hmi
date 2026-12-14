import { describe, it, expect } from "vitest";
import { DEMO_STEPS, MAPPING_DEMO_STEPS, SAMPLE_BRIEF, BOOT_MS } from "./demo";
import { initial, reduce } from "../states/machine";
import { parseBrief } from "../meds/types";

describe("skrip demo", () => {
  it("waktu menaik dan frame berbentuk {code,data}", () => {
    let prev = -1;
    for (const st of DEMO_STEPS) {
      expect(st.atMs).toBeGreaterThanOrEqual(prev);
      prev = st.atMs;
      expect(typeof (st.frame as { code: string }).code).toBe("string");
    }
  });
  it("berakhir di ARRIVED dengan BRIEF tersimpan", () => {
    let s = initial(0);
    for (const st of DEMO_STEPS) s = reduce(s, st.frame, st.atMs);
    expect(s.state).toBe("ARRIVED");
    expect(s.brief?.items).toHaveLength(3);
  });
  it("mulai dari layar persiapan, lalu IDLE bermode navigasi sebelum tugas", () => {
    let s = initial(0);
    for (const st of DEMO_STEPS) {
      s = reduce(s, st.frame, st.atMs);
      if (st.atMs > 0 && st.atMs < BOOT_MS) expect(s.state).toBe("BOOTING");
      if (st.atMs === BOOT_MS + 200) { expect(s.state).toBe("IDLE"); expect(s.init?.mode).toBe("NAVIGATION"); }
    }
  });
  it("contoh BRIEF valid menurut parser", () => {
    expect(parseBrief(SAMPLE_BRIEF)?.items[2].dose).toBeNull();
    expect(parseBrief(SAMPLE_BRIEF)?.items[1].handling).toBe("COLD_CHAIN");
  });
  it("demo pemetaan: Bersiap (mode pemetaan) → Memetakan 3 titik → Bersiap (mode navigasi) → IDLE", () => {
    let s = initial(0), prev = -1;
    const seen: string[] = [];
    for (const st of MAPPING_DEMO_STEPS) {
      expect(st.atMs).toBeGreaterThanOrEqual(prev);
      prev = st.atMs;
      s = reduce(s, st.frame, st.atMs);
      const tag = `${s.state}:${s.init?.mode ?? "-"}`;
      if (seen[seen.length - 1] !== tag) seen.push(tag);
    }
    expect(seen).toContain("BOOTING:MAPPING");
    expect(seen).toContain("MAPPING:MAPPING");
    expect(seen).toContain("BOOTING:NAVIGATION");
    expect(s.state).toBe("IDLE");
    expect(s.mapping?.flags.map((f) => f.label)).toEqual(["Bed R-101 A", "Bed R-102 A", "Bed R-103 A"]);
  });
});
