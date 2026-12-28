import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { IDLE, reduceCall, type CallState } from "./callMachine";
import { CallSession, LoopbackNurse, VOICE_CONSTRAINTS } from "./session";

// autoAnswer disimpan demi kompatibilitas, tetapi panggilan SELALU diangkat otomatis (pasien tidak menyentuh tablet).
export interface CallSettings { autoAnswer: boolean; iceServers: string } // iceServers: JSON, [] = hanya jaringan lokal
export const DEFAULT_CALL_SETTINGS: CallSettings = { autoAnswer: true, iceServers: "[]" };

const STORE = "nevo-hmi-call";
export function loadCallSettings(): CallSettings {
  try { return { ...DEFAULT_CALL_SETTINGS, ...(JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<CallSettings>) }; } catch { return DEFAULT_CALL_SETTINGS; }
}
export function saveCallSettings(s: CallSettings) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* abaikan */ } }

export function parseIceServers(json: string): RTCIceServer[] {
  try { const v = JSON.parse(json); return Array.isArray(v) ? (v as RTCIceServer[]) : []; } catch { return []; }
}

interface Deps {
  /** Kirim ke robot/gateway; false bila tidak tersambung (maka perawat tiruan memakai loopback). */
  send: (code: string, data?: Record<string, unknown>) => boolean;
  /** Masukkan frame seolah dari jaringan (dipakai perawat tiruan). */
  inject: (frame: unknown) => void;
  subscribe: (fn: (f: { code: string; data: Record<string, unknown> }) => void) => () => void;
  settings: CallSettings;
  note: (text: string) => void;
}

/** Panggilan dari tablet yang tidak diangkat dalam waktu ini berakhir sendiri (mis. web belum mendukung, tanpa jaringan). */
export const OUTGOING_TIMEOUT_MS = 20_000;
/** Server menutup panggilan yang tidak tersambung setelah 45 dtk; batas ini berlaku bila kabar itu tidak sampai. */
export const CONNECTING_TIMEOUT_MS = 60_000;

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function useCall({ send, inject, subscribe, settings, note }: Deps) {
  const [call, dispatch] = useReducer(reduceCall, IDLE);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<CallSession | null>(null);
  const nurse = useRef<LoopbackNurse | null>(null);
  const callRef = useRef<CallState>(call);
  callRef.current = call;
  const cfg = useRef(settings);
  cfg.current = settings;

  /** Kirim sinyal; tanpa jaringan, "perawat" loopback menerimanya. */
  const signalOut = useCallback((code: string, data: Record<string, unknown> = {}) => {
    if (!send(code, data)) { note(`→ ${code} (loopback)`); void nurse.current?.fromHmi(code, data); } else note(`→ ${code}`);
  }, [send, note]);

  const teardown = useCallback(() => {
    session.current?.close(); session.current = null;
    nurse.current?.close(); nurse.current = null;
  }, []);

  /** Siapkan sesi suara untuk panggilan ini (mikrofon saja). */
  const open = useCallback(async (callId: string) => {
    // hanya sesi lama; perawat tiruan untuk panggilan ini sudah dibuat simulateIncoming dan tidak boleh ikut ditutup
    session.current?.close(); session.current = null;
    setError(null);
    const s = new CallSession({
      send: (c, d) => signalOut(c, d),
      iceServers: parseIceServers(cfg.current.iceServers),
      onLocal: setLocal, onRemote: setRemote,
      onConnected: () => dispatch({ type: "connected" }),
      onFailed: (reason) => dispatch({ type: "failed", reason }),
    }, callId);
    session.current = s;
    try { await s.prepare(); } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg === "INSECURE_CONTEXT" ? "Mikrofon butuh HTTPS atau localhost." : "Mikrofon tidak dapat dipakai. Periksa izin.");
      dispatch({ type: "failed", reason: "MEDIA_ERROR" });
      signalOut("CALL_END", { call_id: callId, reason: "MEDIA_ERROR" }); // perawat tidak menunggu sampai batas waktu
      return null;
    }
    return s;
  }, [signalOut, teardown]);

  // frame jaringan -> mesin panggilan + sinyal ke sesi
  useEffect(() => subscribe(({ code, data }) => {
    if (!code.startsWith("CALL_")) return;
    dispatch({ type: "frame", code, data });
    const cur = callRef.current;
    if (code === "CALL_SIGNAL" && data.call_id === cur.callId) void session.current?.signal(String(data.kind), data.payload);
    if (code === "CALL_ACCEPT" && cur.phase === "outgoing" && data.call_id === cur.callId) void session.current?.offer();
  }), [subscribe]);

  // sisi samping tiap perubahan fase
  const lastPhase = useRef(call.phase);
  useEffect(() => {
    const prev = lastPhase.current;
    lastPhase.current = call.phase;
    if (call.phase === prev) return;
    if (call.phase === "incoming") void accept();
    if (call.phase === "connecting" || call.phase === "outgoing") send("CALL_STATE", { in_call: true });
    if (call.phase === "outgoing") {
      // tanpa ini layar "Memanggil" (dan penjelasan obat yang dijeda) tertahan selamanya bila tidak ada yang mengangkat
      const t = setTimeout(() => dispatch({ type: "failed", reason: "NO_ANSWER" }), OUTGOING_TIMEOUT_MS);
      return () => clearTimeout(t);
    }
    if (call.phase === "connecting") {
      const t = setTimeout(() => dispatch({ type: "failed", reason: "TIMEOUT" }), CONNECTING_TIMEOUT_MS);
      return () => clearTimeout(t);
    }
    if (call.phase === "ended") {
      if (call.reason !== "HANGUP" && call.reason !== "DECLINED") note(`Panggilan berakhir: ${call.reason}`);
      send("CALL_STATE", { in_call: false });
      teardown();
      const t = setTimeout(() => dispatch({ type: "reset" }), 2500);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.phase]);

  async function accept() {
    const cur = callRef.current;
    if (cur.phase !== "incoming" || !cur.callId) return;
    dispatch({ type: "accept" });
    const s = await open(cur.callId);
    if (s) signalOut("CALL_ACCEPT", { call_id: cur.callId });
  }
  const decline = () => { const id = callRef.current.callId; dispatch({ type: "decline" }); if (id) signalOut("CALL_DECLINE", { call_id: id }); };
  const hangup = () => { const id = callRef.current.callId; dispatch({ type: "hangup" }); if (id) signalOut("CALL_END", { call_id: id, reason: "HANGUP" }); };
  /** Uji dari Pengaturan (Mode Perawat): tablet memanggil web. Perawat mengangkat di web; offer dibuat setelah CALL_ACCEPT. */
  const start = async () => {
    const id = uuid();
    dispatch({ type: "start", callId: id });
    const s = await open(id);
    if (!s) return;
    signalOut("CALL_REQUEST", { call_id: id, from: { role: "PATIENT" } });
  };

  /** Uji tanpa web: perawat tiruan (loopback) menelepon memakai mikrofon halaman ini. */
  const simulateIncoming = async () => {
    const id = uuid();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: VOICE_CONSTRAINTS });
      nurse.current?.close();
      nurse.current = new LoopbackNurse(stream, id, (f) => inject(f));
    } catch { setError("Mikrofon tidak dapat dipakai. Periksa izin / HTTPS."); return; }
    inject({ code: "CALL_REQUEST", data: { call_id: id, from: { role: "NURSE", name: "Perawat Uji" } } });
  };

  useEffect(() => teardown, [teardown]);

  return { call, local, remote, error, accept, decline, hangup, start, simulateIncoming };
}
