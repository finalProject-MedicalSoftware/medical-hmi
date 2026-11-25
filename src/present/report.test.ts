import { describe, it, expect } from "vitest";
import { newReport, reportFrame } from "./report";

describe("HMI_REPORT", () => {
  it("tanpa identitas di BRIEF: verifikasi tidak diperlukan", () => {
    const r = newReport(1, false);
    expect(r.identity).toEqual({ required: false, verified: true, method: "not_required", mismatches: 0 });
  });
  it("frame tidak memuat data pasien dan selalu punya waktu selesai", () => {
    const f = reportFrame(newReport(2, true));
    expect(typeof f.presentDoneAt).toBe("string");
    expect(JSON.stringify(f)).not.toMatch(/mrn|name|allerg(?!yShown)/i);
  });
});
