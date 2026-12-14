import { describe, it, expect } from "vitest";
import { IDLE, reduceCall, type CallEvent, type CallState } from "./callMachine";

const run = (events: CallEvent[], s: CallState = IDLE) => events.reduce(reduceCall, s);
const req = (id: string, role = "NURSE"): CallEvent => ({ type: "frame", code: "CALL_REQUEST", data: { call_id: id, from: { role, name: "Siti Rahmawati" } } });

describe("mesin panggilan", () => {
  it("perawat memanggil: incoming -> accept -> connecting -> active -> CALL_END", () => {
    const s = run([req("c1"), { type: "accept" }, { type: "connected" }]);
    expect(s).toMatchObject({ phase: "active", callId: "c1", role: "callee", peer: { role: "NURSE", name: "Siti Rahmawati" } });
    expect(run([{ type: "frame", code: "CALL_END", data: { call_id: "c1", reason: "TIMEOUT" } }], s)).toMatchObject({ phase: "ended", reason: "TIMEOUT" });
  });
  it("uji dari tablet: outgoing -> CALL_ACCEPT perawat -> connecting; ditolak -> ended", () => {
    const out = run([{ type: "start", callId: "p1" }]);
    expect(out).toMatchObject({ phase: "outgoing", role: "caller" });
    expect(run([{ type: "frame", code: "CALL_ACCEPT", data: { call_id: "p1" } }], out).phase).toBe("connecting");
    expect(run([{ type: "frame", code: "CALL_DECLINE", data: { call_id: "p1" } }], out)).toMatchObject({ phase: "ended", reason: "DECLINED" });
  });
  it("satu panggilan aktif per robot: request kedua dan call_id lain diabaikan", () => {
    const s = run([req("c1")]);
    expect(reduceCall(s, req("c2")).callId).toBe("c1");
    expect(reduceCall(s, { type: "frame", code: "CALL_END", data: { call_id: "zzz" } }).phase).toBe("incoming");
  });
  it("frame rusak (tanpa call_id) diabaikan; tolak dan putus", () => {
    expect(reduceCall(IDLE, { type: "frame", code: "CALL_REQUEST", data: {} })).toBe(IDLE);
    expect(run([req("c1"), { type: "decline" }])).toMatchObject({ phase: "ended", reason: "DECLINED" });
    expect(run([req("c1"), { type: "accept" }, { type: "hangup" }])).toMatchObject({ phase: "ended", reason: "HANGUP" });
  });
  it("gagal menyambung dan reset kembali idle; hangup saat idle tidak berubah", () => {
    expect(run([req("c1"), { type: "accept" }, { type: "failed", reason: "ICE_FAILED" }])).toMatchObject({ phase: "ended", reason: "ICE_FAILED" });
    expect(run([req("c1"), { type: "decline" }, { type: "reset" }])).toBe(IDLE);
    expect(reduceCall(IDLE, { type: "hangup" })).toBe(IDLE);
  });
  it("panggilan baru boleh masuk setelah ended", () => {
    expect(run([req("c1"), { type: "decline" }, req("c2")]).callId).toBe("c2");
  });
  it("tanpa role di CALL_REQUEST dianggap perawat; CALL_ACCEPT `by` mengisi nama perawat yang mengangkat", () => {
    expect(reduceCall(IDLE, { type: "frame", code: "CALL_REQUEST", data: { call_id: "x" } }).peer).toEqual({ role: "NURSE", name: null });
    const out = run([{ type: "start", callId: "p2" }, { type: "frame", code: "CALL_ACCEPT", data: { call_id: "p2", by: { role: "NURSE", name: "Dewi Lestari" } } }]);
    expect(out).toMatchObject({ phase: "connecting", peer: { role: "NURSE", name: "Dewi Lestari" } });
  });
});
