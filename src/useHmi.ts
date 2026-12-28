import { useCallback, useEffect, useRef, useState } from "react";
import { initial, reduce, tick, type HmiState } from "./states/machine";
import { RobotLink, type LinkInfo, type LinkNotice, type SocketFactory, type SocketLike } from "./link/robotLink";
import { migrate, type LinkConfig } from "./link/config";
import { isRobotOnline, PRESENCE_TTL_MS, robotSeen } from "./link/presence";
import { KEY_CONFIG, loadDeviceToken, loadInstanceId, saveDeviceToken } from "./link/storage";
import { isNative } from "./native";
import { loadTelemetry, reduceTelemetry, saveTelemetry, type Telemetry } from "./link/telemetry";

/** Konfigurasi tersimpan (non-rahasia). Token perangkat disimpan terpisah (link/storage.ts). */
export function loadConfig(): LinkConfig {
  let c: LinkConfig;
  try { c = migrate(JSON.parse(localStorage.getItem(KEY_CONFIG) ?? "{}")); } catch { c = migrate({}); }
  // Produksi: mode simulasi tidak ada; konfigurasi lama "sim" dialihkan ke gateway.
  return !import.meta.env.DEV && c.transport === "sim" ? { ...c, transport: "gateway" } : c;
}
const saveConfig = (c: LinkConfig) => { try { localStorage.setItem(KEY_CONFIG, JSON.stringify(c)); } catch { /* abaikan */ } };

/** Baris log frame untuk Diagnostik. Nilai token apa pun disamarkan (aturan 7). */
export interface FrameLogLine { at: number; dir: "in" | "out" | "info"; code: string; text: string }
const LOG_MAX = 40;
const SECRET_KEYS = /token|secret|password/i;
export function summarize(data: Record<string, unknown>): string {
  const s = JSON.stringify(data, (k, v) => (k && SECRET_KEYS.test(k) && typeof v === "string" ? `${v.slice(0, 4)}••••` : v));
  return s.length > 160 ? `${s.slice(0, 157)}…` : s;
}

const socketFactory: SocketFactory = (url, transport) => {
  if (transport === "usb" && isNative()) return usbFactory(url);
  return new WebSocket(url) as unknown as SocketLike;
};
// plugin USB dimuat terpisah (chunk sendiri); di browser USB memakai WebSocket biasa ke 127.0.0.1
let usbFactory: (url: string) => SocketLike = (url) => new WebSocket(url) as unknown as SocketLike;
void import("./link/usbSocket").then((m) => { usbFactory = m.createUsbSocket; }).catch(() => undefined);

/**
 * Status HMI + sambungan robot. Frame dari jaringan dan dari simulator memakai pintu yang sama (`inject`).
 * Sambung otomatis saat aplikasi dibuka bila transport ≠ sim (tablet kiosk menyala sendiri setelah restart).
 */
export function useHmi({ autoConnect = true, override = null }: { autoConnect?: boolean; override?: LinkConfig | null } = {}) {
  const [hmi, setHmi] = useState<HmiState>(() => initial(Date.now()));
  const [cfg, setCfgState] = useState<LinkConfig>(() => override ?? loadConfig());
  const [info, setInfo] = useState<LinkInfo>({ status: "off" });
  const [robotSeenAt, setRobotSeenAt] = useState<number | null>(null);
  const [paired, setPaired] = useState(false);
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [log, setLog] = useState<FrameLogLine[]>([]);
  const [telemetry, setTelemetry] = useState<Telemetry>(() => loadTelemetry());
  const ident = useRef<{ instanceId: string; token: string | null } | null>(null);
  const link = useRef<RobotLink | null>(null);
  const linkCfg = useRef<string>("");
  const listeners = useRef(new Set<(f: { code: string; data: Record<string, unknown> }) => void>());
  const noticeListeners = useRef(new Set<(n: LinkNotice) => void>());

  const addLog = useCallback((dir: FrameLogLine["dir"], code: string, text: string) => {
    setLog((l) => [{ at: Date.now(), dir, code, text }, ...l].slice(0, LOG_MAX));
  }, []);

  const inject = useCallback((frame: unknown) => {
    setHmi((s) => reduce(s, frame, Date.now()));
    setTelemetry((t) => reduceTelemetry(t, frame, Date.now()));
    const f = frame as { code?: unknown; data?: unknown } | null;
    if (f && typeof f.code === "string" && f.data && typeof f.data === "object") listeners.current.forEach((fn) => fn({ code: f.code as string, data: f.data as Record<string, unknown> }));
  }, []);
  /** Langganan semua frame yang masuk (jaringan + simulator), mis. untuk CALL_*. Mengembalikan fungsi berhenti. */
  const subscribe = useCallback((fn: (f: { code: string; data: Record<string, unknown> }) => void) => { listeners.current.add(fn); return () => { listeners.current.delete(fn); }; }, []);
  const onNotice = useCallback((fn: (n: LinkNotice) => void) => { noticeListeners.current.add(fn); return () => { noticeListeners.current.delete(fn); }; }, []);

  // simpan baterai + peta terakhir (jarang berubah; tidak tiap POSITION)
  useEffect(() => { saveTelemetry(telemetry); }, [telemetry.battery, telemetry.map]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = setInterval(() => setHmi((s) => tick(s, Date.now())), 1000);
    return () => clearInterval(id);
  }, []);

  // denyut gateway berhenti datang = robot dianggap tidak tersambung
  useEffect(() => {
    if (robotSeenAt === null) return;
    const id = setTimeout(() => setRobotSeenAt(null), PRESENCE_TTL_MS);
    return () => clearTimeout(id);
  }, [robotSeenAt]);
  const robotOnline = isRobotOnline(cfg.transport, info.status, robotSeenAt, robotSeenAt ?? 0);

  const disconnect = useCallback(() => { link.current?.close(); link.current = null; linkCfg.current = ""; }, []);

  const build = useCallback((c: LinkConfig) => {
    const id = ident.current!;
    linkCfg.current = JSON.stringify(c);
    return new RobotLink(c, {
      instanceId: id.instanceId,
      token: id.token,
      saveToken: (t) => { id.token = t; setPaired(!!t); void saveDeviceToken(t); },
      createSocket: socketFactory,
    }, {
      onFrame: (f) => { addLog("in", f.code, summarize(f.data)); setRobotSeenAt((at) => robotSeen(at, f, c.robotId, Date.now())); inject(f); },
      onInfo: (i) => { setInfo(i); if (i.status !== "session") setRobotSeenAt(null); if (i.status !== "connecting") addLog("info", i.status, i.detail ?? ""); },
      onNotice: (n) => { addLog("in", n.code, summarize(n.data)); noticeListeners.current.forEach((fn) => fn(n)); },
    });
  }, [addLog, inject]);

  const connect = useCallback((c: LinkConfig = cfg, opts: { force?: boolean } = {}) => {
    if (!ident.current) return;
    disconnect();
    if (c.transport === "sim") { setInfo({ status: "off" }); return; }
    link.current = build(c);
    link.current.connect(opts);
  }, [cfg, build, disconnect]);

  // muat identitas perangkat (instance_id + token tersimpan), lalu sambung otomatis
  useEffect(() => {
    let alive = true;
    void Promise.all([loadInstanceId(), loadDeviceToken()]).then(([iid, tok]) => {
      if (!alive) return;
      ident.current = { instanceId: iid, token: tok };
      setInstanceId(iid); setPaired(!!tok);
      const c = override ?? loadConfig();
      if (autoConnect && c.transport !== "sim") { link.current = build(c); link.current.connect(); }
    });
    return () => { alive = false; link.current?.close(); link.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setCfg = useCallback((c: LinkConfig) => { setCfgState(c); saveConfig(c); }, []);

  /** Pasangkan tablet dengan kode 6 digit (gateway). Sambungan dibuat bila belum ada. */
  const pair = useCallback(async (code: string, c: LinkConfig = cfg) => {
    if (!ident.current) return { ok: false, error: "NOT_READY" };
    const reuse = link.current && linkCfg.current === JSON.stringify(c) && ["open", "unpaired", "pairing", "session"].includes(link.current.status);
    if (!reuse) {
      disconnect();
      link.current = build(c);
    }
    addLog("out", "PAIR", `ui_id ${c.uiId}`);
    return link.current!.pair(code);
  }, [cfg, build, disconnect, addLog]);

  const unpair = useCallback(async () => {
    const l = link.current;
    if (l) { addLog("out", "UNPAIR", ""); return l.unpair(); }
    if (ident.current) ident.current.token = null;
    setPaired(false);
    await saveDeviceToken(null);
    return false;
  }, [addLog]);

  /** Ambil alih sesi UI ID yang dipegang perangkat lain (tombol manual). */
  const takeover = useCallback(() => connect(cfg, { force: true }), [connect, cfg]);

  /** true = terkirim ke robot sungguhan; false = tidak tersambung (pemanggil boleh menyimulasikan). */
  const send = useCallback((code: string, data: Record<string, unknown> = {}) => {
    const ok = link.current?.send(code, data) ?? false;
    if (ok) addLog("out", code, summarize(data));
    return ok;
  }, [addLog]);

  return { hmi, cfg, setCfg, info, robotOnline, paired, instanceId, log, telemetry, inject, subscribe, onNotice, connect, disconnect, pair, unpair, takeover, send };
}

export type HmiApi = ReturnType<typeof useHmi>;
