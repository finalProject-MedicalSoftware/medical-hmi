import { useCallback, useEffect, useRef, useState } from "react";
import { initial, reduce, tick, type HmiState } from "./states/machine";
import { DEFAULT_CONFIG, RobotLink, type LinkConfig, type LinkStatus } from "./link/robotLink";

const STORE = "nevo-hmi-link";

/** Konfigurasi tersimpan (tanpa token: token tidak pernah ditulis ke penyimpanan). */
export function loadConfig(): LinkConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<LinkConfig>;
    return { ...DEFAULT_CONFIG, ...raw, token: "" };
  } catch { return DEFAULT_CONFIG; }
}
const saveConfig = (c: LinkConfig) => { try { localStorage.setItem(STORE, JSON.stringify({ ...c, token: "" })); } catch { /* abaikan */ } };

/** Status HMI + sambungan robot. Frame dari jaringan dan dari simulator memakai pintu yang sama (`inject`). */
export function useHmi(initialConfig: LinkConfig = loadConfig()) {
  const [hmi, setHmi] = useState<HmiState>(() => initial(Date.now()));
  const [cfg, setCfgState] = useState<LinkConfig>(initialConfig);
  const [status, setStatus] = useState<LinkStatus>("off");
  const [detail, setDetail] = useState<string | undefined>();
  const link = useRef<RobotLink | null>(null);
  const listeners = useRef(new Set<(f: { code: string; data: Record<string, unknown> }) => void>());

  const inject = useCallback((frame: unknown) => {
    setHmi((s) => reduce(s, frame, Date.now()));
    const f = frame as { code?: unknown; data?: unknown } | null;
    if (f && typeof f.code === "string" && f.data && typeof f.data === "object") listeners.current.forEach((fn) => fn({ code: f.code as string, data: f.data as Record<string, unknown> }));
  }, []);
  /** Langganan semua frame yang masuk (jaringan + simulator), mis. untuk CALL_*. Mengembalikan fungsi berhenti. */
  const subscribe = useCallback((fn: (f: { code: string; data: Record<string, unknown> }) => void) => { listeners.current.add(fn); return () => { listeners.current.delete(fn); }; }, []);

  useEffect(() => {
    const id = setInterval(() => setHmi((s) => tick(s, Date.now())), 1000);
    return () => clearInterval(id);
  }, []);

  const disconnect = useCallback(() => { link.current?.close(); link.current = null; }, []);
  const connect = useCallback((c: LinkConfig) => {
    disconnect();
    if (c.mode === "sim") { setStatus("off"); return; }
    link.current = new RobotLink(c, {
      onFrame: (f) => inject(f),
      onStatus: (s, d) => { setStatus(s); setDetail(d); },
    });
    link.current.connect();
  }, [disconnect, inject]);
  useEffect(() => disconnect, [disconnect]);

  const setCfg = useCallback((c: LinkConfig) => { setCfgState(c); saveConfig(c); }, []);
  /** true = terkirim ke robot sungguhan; false = tidak tersambung (pemanggil boleh menyimulasikan). */
  const send = useCallback((code: string, data: Record<string, unknown> = {}) => link.current?.send(code, data) ?? false, []);

  return { hmi, cfg, setCfg, status, detail, inject, subscribe, connect, disconnect, send };
}
