import { describe, it, expect, beforeEach } from "vitest";
import { ackReport, loadReport, newReport, pendingReports, reportFrame, saveReport } from "./report";

const ID = "11111111-1111-4111-8111-111111111111";
const mem = new Map<string, string>();

describe("HMI_REPORT", () => {
  beforeEach(() => {
    mem.clear();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } } });
  });
  it("tanpa identitas di BRIEF: verifikasi tidak diperlukan", () => {
    const r = newReport(1, false);
    expect(r.identity).toEqual({ required: false, verified: true, method: "not_required", mismatches: 0 });
  });
  it("frame tidak memuat data pasien; waktu selesai kosong selama penjelasan belum selesai", () => {
    const f = reportFrame(newReport(2, true, ID));
    expect(f.presentDoneAt).toBeNull();
    expect(JSON.stringify(f)).not.toMatch(/mrn|name|allerg(?!yShown)/i);
  });
  it("laporan ditahan sampai revisi terbarunya dibalas", () => {
    saveReport({ ...newReport(1, true, ID), revision: 1 });
    saveReport({ ...newReport(1, true, ID), revision: 2, replays: 1 });
    ackReport(ID, 1);
    expect(pendingReports().map((r) => r.revision)).toEqual([2]);
    ackReport(ID, 2);
    expect(pendingReports()).toEqual([]);
    expect(loadReport(ID)?.replays).toBe(1); // tetap ada untuk melanjutkan setelah termuat ulang
  });
});
