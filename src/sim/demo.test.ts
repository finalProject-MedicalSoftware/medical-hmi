import { describe, it, expect } from "vitest";
import { DEMO_STEPS, SAMPLE_BRIEF } from "./demo";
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
  it("contoh BRIEF valid menurut parser", () => {
    expect(parseBrief(SAMPLE_BRIEF)?.items[2].dose).toBeNull();
    expect(parseBrief(SAMPLE_BRIEF)?.items[1].handling).toBe("COLD_CHAIN");
  });
});
