/**
 * Sambungan HMI ke robot. Dua jalur (rancangan hibrida):
 *  - local   : WS lokal robot (nevo_ws_bridge, port 8765) — frame {code,data} apa adanya, tanpa handshake.
 *  - gateway : medical-ws (/ws/v1/deliveries) sebagai sesi `SI UI`; menerima uplink robot, kirim downlink.
 * Token gateway dikirim DI DALAM pesan SI (bukan URL) dan tidak disimpan ke localStorage.
 */

export type LinkMode = "sim" | "local" | "gateway";
export type LinkStatus = "off" | "connecting" | "open" | "closed" | "error";

export interface LinkConfig { mode: LinkMode; url: string; robotId: string; uiId: string; token: string }

export const DEFAULT_CONFIG: LinkConfig = { mode: "sim", url: "ws://localhost:8083/ws/v1/deliveries", robotId: "TFRB5", uiId: "TFUI5", token: "" };

export type FrameClass = { kind: "robot"; frame: { code: string; data: Record<string, unknown> } } | { kind: "link-error"; message: string } | { kind: "ignore" };

/**
 * Pisahkan frame robot dari pesan gateway: ERROR gateway memakai `data.error` (tanpa robot_id),
 * ERROR robot memakai `error_code`. Frame milik robot lain diabaikan.
 */
export function classifyFrame(raw: unknown, robotId: string): FrameClass {
  if (!raw || typeof raw !== "object") return { kind: "ignore" };
  const { code, data } = raw as { code?: unknown; data?: unknown };
  if (typeof code !== "string" || !data || typeof data !== "object") return { kind: "ignore" };
  const d = data as Record<string, unknown>;
  if (code === "ERROR" && typeof d.error === "string" && d.error_code === undefined) return { kind: "link-error", message: d.error };
  if (code === "ACK_SOFT") return { kind: "ignore" };
  if (typeof d.robot_id === "string" && d.robot_id !== robotId) return { kind: "ignore" };
  return { kind: "robot", frame: { code, data: d } };
}

export function outbound(code: string, data: Record<string, unknown>, cfg: LinkConfig) {
  return { code, data: { ...data, robot_id: cfg.robotId, ui_id: cfg.uiId } };
}

export interface Handlers { onFrame: (frame: { code: string; data: Record<string, unknown> }) => void; onStatus: (s: LinkStatus, detail?: string) => void }

export class RobotLink {
  private ws: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = true;

  constructor(private cfg: LinkConfig, private h: Handlers) {}

  connect() {
    this.stopped = false;
    this.open();
  }

  private open() {
    if (this.cfg.mode === "sim" || !this.cfg.url) return;
    this.h.onStatus("connecting");
    let ws: WebSocket;
    try { ws = new WebSocket(this.cfg.url); } catch (e) { this.h.onStatus("error", String(e)); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      if (this.cfg.mode === "gateway") ws.send(JSON.stringify({ code: "SI", data: { type: "UI", ui_id: this.cfg.uiId, token: this.cfg.token } }));
      this.h.onStatus("open");
    };
    ws.onmessage = (ev) => {
      let raw: unknown;
      try { raw = JSON.parse(String(ev.data)); } catch { return; }
      const c = classifyFrame(raw, this.cfg.robotId);
      if (c.kind === "robot") this.h.onFrame(c.frame);
      else if (c.kind === "link-error") this.h.onStatus("error", c.message);
    };
    ws.onerror = () => this.h.onStatus("error");
    ws.onclose = () => {
      this.ws = null;
      if (this.stopped) { this.h.onStatus("off"); return; }
      this.h.onStatus("closed");
      const delay = Math.min(10_000, 1000 * 2 ** this.attempt++);
      this.retry = setTimeout(() => this.open(), delay);
    };
  }

  /** Kirim frame ke robot; false bila belum tersambung. */
  send(code: string, data: Record<string, unknown> = {}): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(outbound(code, data, this.cfg)));
    return true;
  }

  close() {
    this.stopped = true;
    if (this.retry) clearTimeout(this.retry);
    this.ws?.close();
    this.ws = null;
    this.h.onStatus("off");
  }
}
