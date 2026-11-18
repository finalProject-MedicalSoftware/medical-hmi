import { describe, it, expect } from "vitest";
import { DEMO_STEPS } from "./demo";
import { initial, reduce } from "../states/machine";

describe("skrip demo pengantaran", () => {
  it("waktu menaik dan frame berbentuk {code,data}", () => {
    let prev = -1;
    for (const st of DEMO_STEPS) {
      expect(st.atMs).toBeGreaterThanOrEqual(prev);
      prev = st.atMs;
      expect(typeof (st.frame as { code: string }).code).toBe("string");
      expect(st.label).toBeTruthy();
    }
  });
  it("menggerakkan state sesuai alur pengantaran sampai kembali diam", () => {
    let s = initial(0);
    const seen: string[] = [];
    for (const st of DEMO_STEPS) {
      s = reduce(s, st.frame, st.atMs);
      if (seen[seen.length - 1] !== s.state) seen.push(s.state);
    }
    expect(seen).toEqual(["TASK_RECEIVED", "MOVING", "ARRIVED", "PRESENTING", "ROTATING", "WAITING_PICKUP", "COLLECTED", "MOVING", "IDLE"]);
  });
});
