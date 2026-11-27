/**
 * Sambungan HMI ke robot (kontrak docs/api-contracts/hmi.md §10.4 + robot-ws-tifa.md §3a).
 *  - gateway : medical-ws, sesi `SI UI` dengan token perangkat hasil pairing kode 6 digit (PAIR → PAIR_OK).
 *  - local   : WS lokal robot (nevo_ws_bridge) — frame {code,data} apa adanya, tanpa handshake.
 *  - usb     : sama dengan local, lewat ADB forward 127.0.0.1:<port> (plugin WebSocket native Android).
 * Perilaku sesi mengikuti konsep nevo-app (reference-app, tidak disalin): instance_id tetap, sesi aktif setelah ACK_SOFT,
 * DUPLICATE_UI_ID → coba lagi bertahap, close 4001 (diganti) → TIDAK reconnect, ambil alih hanya manual.
 */
import { endpoint, type LinkConfig } from "./config";

export type { LinkConfig, Transport } from "./config";

export type LinkStatus =
  | "off" | "connecting" | "open" | "session"
  | "unpaired" | "pairing" | "duplicate" | "retrying"
  | "replaced" | "revoked" | "failed" | "error";

export interface LinkInfo {
  status: LinkStatus;
  /** keterangan singkat untuk layar (kode error gateway, alasan) */
  detail?: string;
  attempt?: number;
  retryInMs?: number;
  auth?: "device" | "shared" | null;
}

/** Kode keterangan yang tidak mengubah status (balasan downlink dari gateway). */
export interface LinkNotice { code: string; data: Record<string, unknown> }

export type FrameClass =
  | { kind: "robot"; frame: { code: string; data: Record<string, unknown> } }
  | { kind: "gateway"; code: string; data: Record<string, unknown> }
  | { kind: "ignore" };

const GATEWAY_CODES = new Set(["ACK_SOFT", "PAIR_OK", "UNPAIR_OK", "DOWNLINK_SENT", "STOP_DELIVERY", "HMI_REPORT_ACK"]);

/**
 * Pisahkan frame robot dari pesan gateway: ERROR gateway memakai `data.error` (tanpa error_code),
 * ERROR robot memakai `error_code`. Frame milik robot lain diabaikan.
 */
export function classifyFrame(raw: unknown, robotId: string): FrameClass {
  if (!raw || typeof raw !== "object") return { kind: "ignore" };
  const { code, data } = raw as { code?: unknown; data?: unknown };
  if (typeof code !== "string" || !data || typeof data !== "object") return { kind: "ignore" };
  const d = data as Record<string, unknown>;
  if (code === "ERROR" && typeof d.error === "string" && d.error_code === undefined) return { kind: "gateway", code, data: d };
  if (GATEWAY_CODES.has(code)) return { kind: "gateway", code, data: d };
  if (typeof d.robot_id === "string" && d.robot_id !== robotId) return { kind: "ignore" };
  return { kind: "robot", frame: { code, data: d } };
}

export function outbound(code: string, data: Record<string, unknown>, cfg: Pick<LinkConfig, "robotId" | "uiId">) {
  return { code, data: { ...data, robot_id: cfg.robotId, ui_id: cfg.uiId } };
}

/** Bentuk minimal WebSocket (browser) yang juga dipenuhi soket USB native. */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number; reason?: string }) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
}
export type SocketFactory = (url: string, transport: LinkConfig["transport"]) => SocketLike;

export interface LinkDeps {
  instanceId: string;
  /** token perangkat tersimpan (null = belum dipasangkan) */
  token: string | null;
  saveToken: (t: string | null) => void;
  createSocket?: SocketFactory;
  /** acak 0..1 untuk jitter (diinjeksi di tes) */
  random?: () => number;
}

export interface Handlers {
  onFrame: (frame: { code: string; data: Record<string, unknown> }) => void;
  onInfo: (info: LinkInfo) => void;
  onNotice?: (n: LinkNotice) => void;
}

const OPEN = 1;
export const RECONNECT_BASE_MS = 3000, RECONNECT_MAX_MS = 30_000, RECONNECT_MAX_ATTEMPTS = 20;
export const DUPLICATE_DELAYS_MS = [3000, 5000, 10_000, 20_000, 30_000];
const PAIR_TIMEOUT_MS = 10_000;

const browserSocket: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike;

export class RobotLink {
  private ws: SocketLike | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private dupCount = 0;
  private stopped = true;
  private forceNext = false;
  private info: LinkInfo = { status: "off" };
  private token: string | null;
  private pending: { code: string; resolve: (r: { ok: boolean; error?: string }) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private unpairWait: { resolve: (ok: boolean) => void; timer: ReturnType<typeof setTimeout> } | null = null;

  constructor(private cfg: LinkConfig, private deps: LinkDeps, private h: Handlers) {
    this.token = deps.token;
  }

  get status(): LinkStatus { return this.info.status; }
  get hasToken(): boolean { return !!this.token; }

  private set(info: LinkInfo) { this.info = info; this.h.onInfo(info); }

  /** Mulai (atau ulang) sambungan. `force` = ambil alih sesi UI ID yang dipegang perangkat lain (tombol manual). */
  connect(opts: { force?: boolean } = {}) {
    this.stopped = false;
    this.forceNext = !!opts.force;
    this.attempts = 0;
    this.dupCount = 0;
    this.clearRetry();
    this.dropSocket();
    this.open();
  }

  private clearRetry() { if (this.retry) { clearTimeout(this.retry); this.retry = null; } }

  /** Lepas soket tanpa memicu reconnect (handler dimatikan dulu). */
  private dropSocket(code = 1000, reason = "client") {
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onerror = null;
    ws.onclose = null;
    try { ws.close(code, reason); } catch { /* sudah tertutup */ }
  }

  private open() {
    if (this.cfg.transport === "sim") { this.set({ status: "off" }); return; }
    const url = endpoint(this.cfg);
    if (!url) { this.set({ status: "error", detail: "Alamat belum diisi di Pengaturan → Koneksi" }); return; }
    this.set({ status: "connecting", attempt: this.attempts });
    let ws: SocketLike;
    try { ws = (this.deps.createSocket ?? browserSocket)(url, this.cfg.transport); } catch (e) { this.set({ status: "error", detail: String(e) }); this.scheduleReconnect(); return; }
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      if (this.cfg.transport !== "gateway") { this.attempts = 0; this.set({ status: "session", auth: null }); return; }
      this.set({ status: "open" });
      if (this.pending?.code === "PAIR") return; // PAIR dikirim saat soket terbuka (lihat pair())
      if (this.token) this.sendSI(); else this.set({ status: "unpaired", detail: "Tablet belum dipasangkan" });
    };
    ws.onmessage = (ev) => { if (this.ws === ws) this.onMessage(ev.data); };
    ws.onerror = () => { /* penutupan menyusul lewat onclose */ };
    ws.onclose = (ev) => { if (this.ws === ws) { this.ws = null; this.onClose(ev.code); } };
  }

  private raw(payload: unknown): boolean {
    if (!this.ws || this.ws.readyState !== OPEN) return false;
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  private sendSI() {
    const data: Record<string, unknown> = { type: "UI", ui_id: this.cfg.uiId, instance_id: this.deps.instanceId, device_token: this.token };
    if (this.forceNext) data.force = true;
    this.forceNext = false;
    this.raw({ code: "SI", data });
  }

  private onMessage(rawData: unknown) {
    let msg: unknown;
    try { msg = JSON.parse(String(rawData)); } catch { return; }
    const c = classifyFrame(msg, this.cfg.robotId);
    if (c.kind === "robot") { this.h.onFrame(c.frame); return; }
    if (c.kind !== "gateway") return;
    const { code, data } = c;
    if (code === "ACK_SOFT") {
      this.attempts = 0; this.dupCount = 0;
      this.set({ status: "session", auth: data.auth === "device" || data.auth === "shared" ? data.auth : null });
      return;
    }
    if (code === "PAIR_OK") {
      const t = typeof data.device_token === "string" ? data.device_token : "";
      if (!t) return;
      this.token = t; this.deps.saveToken(t);
      this.resolvePending({ ok: true });
      this.sendSI();
      return;
    }
    if (code === "UNPAIR_OK") {
      this.token = null; this.deps.saveToken(null);
      if (this.unpairWait) { clearTimeout(this.unpairWait.timer); this.unpairWait.resolve(true); this.unpairWait = null; }
      return;
    }
    if (code === "ERROR") {
      const e = String(data.error);
      if (e === "PAIR_INVALID" || e === "PAIR_RATE_LIMITED") {
        this.set({ status: "unpaired", detail: e });
        this.resolvePending({ ok: false, error: e });
        return;
      }
      if (e === "DEVICE_UNPAIRED") {
        this.token = null; this.deps.saveToken(null);
        this.set({ status: "unpaired", detail: "Perangkat tidak lagi dipasangkan. Pasangkan ulang." });
        return;
      }
      if (e === "DUPLICATE_UI_ID") { this.onDuplicate(); return; }
      if (e === "UNAUTHORIZED" || e === "INVALID_SI") { this.set({ status: "error", detail: e }); return; }
    }
    this.h.onNotice?.({ code, data });
  }

  private resolvePending(r: { ok: boolean; error?: string }) {
    if (!this.pending) return;
    clearTimeout(this.pending.timer);
    this.pending.resolve(r);
    this.pending = null;
  }

  /** UI ID dipegang socket lain: kemungkinan sesi lama kita masih tercatat → coba lagi bertahap (tanpa ambil alih otomatis). */
  private onDuplicate() {
    const delay = DUPLICATE_DELAYS_MS[Math.min(this.dupCount, DUPLICATE_DELAYS_MS.length - 1)] + Math.floor((this.deps.random ?? Math.random)() * 1000);
    this.dupCount += 1;
    this.set({ status: "duplicate", detail: "UI ID sedang dipakai perangkat lain", attempt: this.dupCount, retryInMs: delay });
    this.dropSocket(4000, "duplicate");
    this.clearRetry();
    this.retry = setTimeout(() => { this.retry = null; if (!this.stopped) this.open(); }, delay);
  }

  private onClose(code: number) {
    if (this.stopped) { this.set({ status: "off" }); return; }
    if (code === 4001) { this.stopped = true; this.set({ status: "replaced", detail: "Sesi diambil alih koneksi lain" }); return; }
    if (code === 4002) {
      this.stopped = true; this.token = null; this.deps.saveToken(null);
      this.set({ status: "revoked", detail: "Tablet dicabut oleh admin. Pasangkan ulang." });
      return;
    }
    if (this.info.status === "duplicate") return; // jadwal ulang sudah dipasang onDuplicate
    this.scheduleReconnect();
  }

  private scheduleReconnect() {
    this.clearRetry();
    if (this.attempts >= RECONNECT_MAX_ATTEMPTS) {
      this.stopped = true;
      this.set({ status: "failed", detail: `Gagal tersambung setelah ${RECONNECT_MAX_ATTEMPTS} percobaan`, attempt: this.attempts });
      return;
    }
    this.attempts += 1;
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** (this.attempts - 1), RECONNECT_MAX_MS) + Math.floor((this.deps.random ?? Math.random)() * 1000);
    this.set({ status: "retrying", attempt: this.attempts, retryInMs: delay });
    this.retry = setTimeout(() => { this.retry = null; if (!this.stopped) this.open(); }, delay);
  }

  /** Tukar kode 6 digit dengan token perangkat (gateway saja). Setelah PAIR_OK langsung SI. */
  pair(code: string): Promise<{ ok: boolean; error?: string }> {
    if (this.cfg.transport !== "gateway") return Promise.resolve({ ok: false, error: "NOT_GATEWAY" });
    if (!/^\d{6}$/.test(code)) return Promise.resolve({ ok: false, error: "PAIR_INVALID" });
    this.resolvePending({ ok: false, error: "SUPERSEDED" });
    return new Promise((resolve) => {
      const timer = setTimeout(() => { this.pending = null; resolve({ ok: false, error: "TIMEOUT" }); }, PAIR_TIMEOUT_MS);
      this.pending = { code: "PAIR", resolve, timer };
      const msg = { code: "PAIR", data: { ui_id: this.cfg.uiId, code, instance_id: this.deps.instanceId } };
      this.set({ status: "pairing" });
      if (this.raw(msg)) return;
      // belum ada soket: buka, lalu kirim PAIR saat terbuka
      this.stopped = false;
      this.clearRetry();
      this.dropSocket();
      this.open();
      const ws = this.ws as SocketLike | null;
      if (!ws) return;
      const prevOpen = ws.onopen;
      ws.onopen = (ev) => { prevOpen?.(ev); this.raw(msg); };
    });
  }

  /** "Lupakan perangkat": cabut token di gateway (bila tersambung) lalu hapus lokal. */
  async unpair(): Promise<boolean> {
    let ok = false;
    if (this.info.status === "session" && this.info.auth === "device") {
      ok = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => { this.unpairWait = null; resolve(false); }, 5000);
        this.unpairWait = { resolve, timer };
        if (!this.raw({ code: "UNPAIR", data: {} })) { clearTimeout(timer); this.unpairWait = null; resolve(false); }
      });
    }
    this.token = null;
    this.deps.saveToken(null);
    this.close();
    return ok;
  }

  /** Kirim frame ke robot; false bila sesi belum siap (pemanggil boleh menyimulasikan). */
  send(code: string, data: Record<string, unknown> = {}): boolean {
    if (this.info.status !== "session") return false;
    return this.raw(outbound(code, data, this.cfg));
  }

  close() {
    this.stopped = true;
    this.clearRetry();
    this.resolvePending({ ok: false, error: "CLOSED" });
    this.dropSocket();
    this.set({ status: "off" });
  }
}
