/**
 * Konfigurasi sambungan HMI (kontrak docs/api-contracts/hmi.md §10.4).
 * Nilai bawaan dari env build (VITE_*), lalu ditimpa dari Pengaturan → Koneksi (disimpan di tablet).
 * Tidak ada URL/port/ID yang ditulis di kode (AGENTS.md aturan 4).
 */

/** sim = tanpa robot (demo); gateway = medical-ws lewat Wi-Fi (SI UI + token perangkat);
 *  local = WS lokal robot (nevo_ws_bridge) lewat Wi-Fi; usb = ADB forward 127.0.0.1:<port> (plugin native). */
export type Transport = "sim" | "gateway" | "local" | "usb";

export interface LinkConfig {
  transport: Transport;
  gatewayUrl: string;
  localUrl: string;
  usbPort: number;
  robotId: string;
  uiId: string;
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const TRANSPORTS: Transport[] = ["sim", "gateway", "local", "usb"];

export const ENV_DEFAULTS: LinkConfig = {
  transport: TRANSPORTS.includes(env.VITE_LINK_TRANSPORT as Transport) ? (env.VITE_LINK_TRANSPORT as Transport) : "sim",
  gatewayUrl: env.VITE_WS_URL ?? "",
  localUrl: env.VITE_LOCAL_WS_URL ?? "",
  usbPort: Number(env.VITE_USB_PORT) || 0,
  robotId: env.VITE_ROBOT_ID ?? "",
  uiId: env.VITE_UI_ID ?? "",
};

export const TRANSPORT_LABEL: Record<Transport, string> = {
  sim: "Simulasi (tanpa robot)", gateway: "Gateway medical-ws (Wi-Fi)", local: "WS lokal robot (Wi-Fi)", usb: "Kabel USB (ADB forward)",
};

/** Alamat yang dibuka untuk transport terpilih ("" = belum lengkap). */
export function endpoint(c: LinkConfig): string {
  if (c.transport === "gateway") return c.gatewayUrl.trim();
  if (c.transport === "local") return c.localUrl.trim();
  if (c.transport === "usb") return c.usbPort > 0 ? `ws://127.0.0.1:${c.usbPort}` : "";
  return "";
}

const ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

/** Daftar masalah konfigurasi (kosong = siap disambungkan). Pesan untuk perawat/teknisi. */
export function validate(c: LinkConfig): string[] {
  const out: string[] = [];
  if (c.transport === "sim") return out;
  if (!ID_RE.test(c.robotId)) out.push("Robot ID wajib diisi (huruf, angka, titik, minus, garis bawah).");
  if (c.transport === "gateway" && !ID_RE.test(c.uiId)) out.push("UI ID wajib diisi.");
  if (c.transport === "usb") {
    if (!(c.usbPort >= 1 && c.usbPort <= 65535)) out.push("Port USB harus 1–65535.");
  } else {
    const url = endpoint(c);
    if (!/^wss?:\/\/[^\s/]+/.test(url)) out.push("Alamat harus diawali ws:// atau wss://.");
  }
  return out;
}

/** Baca konfigurasi tersimpan; format lama ({mode, url, token}) dimigrasikan, token lama DIBUANG. */
export function migrate(raw: unknown): LinkConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (k: string, d: string) => (typeof r[k] === "string" ? (r[k] as string) : d);
  const legacyMode = typeof r.mode === "string" ? r.mode : null;
  const transport = TRANSPORTS.includes(r.transport as Transport) ? (r.transport as Transport)
    : legacyMode && TRANSPORTS.includes(legacyMode as Transport) ? (legacyMode as Transport) : ENV_DEFAULTS.transport;
  const legacyUrl = typeof r.url === "string" ? r.url : "";
  return {
    transport,
    gatewayUrl: str("gatewayUrl", legacyMode === "gateway" && legacyUrl ? legacyUrl : ENV_DEFAULTS.gatewayUrl),
    localUrl: str("localUrl", legacyMode === "local" && legacyUrl ? legacyUrl : ENV_DEFAULTS.localUrl),
    usbPort: typeof r.usbPort === "number" && Number.isFinite(r.usbPort) ? r.usbPort : ENV_DEFAULTS.usbPort,
    robotId: str("robotId", ENV_DEFAULTS.robotId),
    uiId: str("uiId", ENV_DEFAULTS.uiId),
  };
}
