/**
 * Mesin status panggilan SUARA perawat <-> pasien (murni). Sinyal lewat gateway:
 * CALL_REQUEST / CALL_ACCEPT / CALL_DECLINE / CALL_SIGNAL / CALL_END (kontrak hmi.md "Panggilan suara perawat").
 * Pasien tidak menyentuh tablet: panggilan dimulai & diakhiri perawat dari web, tablet mengangkat otomatis.
 */
export type CallPhase = "idle" | "incoming" | "outgoing" | "connecting" | "active" | "ended";
export type CallRole = "callee" | "caller";

export interface CallState {
  phase: CallPhase;
  callId: string | null;
  role: CallRole | null;
  peer: { role: string; name: string | null } | null;
  reason: string | null; // alasan berakhir
}

export const IDLE: CallState = { phase: "idle", callId: null, role: null, peer: null, reason: null };

export type CallEvent =
  | { type: "frame"; code: string; data: Record<string, unknown> }
  | { type: "start"; callId: string } // pasien/perawat memulai dari HMI
  | { type: "accept" } | { type: "decline" } | { type: "hangup" }
  | { type: "connected" } | { type: "failed"; reason: string } | { type: "reset" };

const str = (v: unknown) => (typeof v === "string" ? v : null);

export function reduceCall(s: CallState, e: CallEvent): CallState {
  switch (e.type) {
    case "reset": return IDLE;
    case "start":
      return s.phase === "idle" || s.phase === "ended"
        ? { phase: "outgoing", callId: e.callId, role: "caller", peer: { role: "NURSE", name: null }, reason: null } : s;
    case "accept": return s.phase === "incoming" ? { ...s, phase: "connecting" } : s;
    case "decline": return s.phase === "incoming" ? { ...s, phase: "ended", reason: "DECLINED" } : s;
    case "hangup": return s.phase === "idle" || s.phase === "ended" ? s : { ...s, phase: "ended", reason: "HANGUP" };
    case "connected": return s.phase === "connecting" ? { ...s, phase: "active" } : s;
    case "failed": return s.phase === "idle" || s.phase === "ended" ? s : { ...s, phase: "ended", reason: e.reason };
    case "frame": {
      const id = str(e.data.call_id);
      if (!id) return s;
      if (e.code === "CALL_REQUEST") {
        if (s.phase !== "idle" && s.phase !== "ended") return s; // satu panggilan aktif per robot
        const from = (e.data.from ?? {}) as Record<string, unknown>;
        return { phase: "incoming", callId: id, role: "callee", peer: { role: str(from.role) ?? "NURSE", name: str(from.name) }, reason: null };
      }
      if (id !== s.callId) return s; // panggilan lain: abaikan
      if (e.code === "CALL_ACCEPT" && s.phase === "outgoing") {
        // `by` = perawat yang mengangkat di web (nama tampil di tablet)
        const by = (e.data.by ?? {}) as Record<string, unknown>;
        return { ...s, phase: "connecting", peer: { role: str(by.role) ?? s.peer?.role ?? "NURSE", name: str(by.name) ?? s.peer?.name ?? null } };
      }
      if (e.code === "CALL_DECLINE" && s.phase === "outgoing") return { ...s, phase: "ended", reason: "DECLINED" };
      if (e.code === "CALL_END" && s.phase !== "idle" && s.phase !== "ended") return { ...s, phase: "ended", reason: str(e.data.reason) ?? "HANGUP" };
      return s;
    }
  }
}
