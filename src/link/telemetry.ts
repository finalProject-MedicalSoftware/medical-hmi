/**
 * Telemetri robot untuk halaman Pengaturan (pola websocketStore tifa-app/nevo-app: baterai, posisi, peta terakhir).
 * Murni (tanpa React) supaya mudah diuji. Hanya MEMBACA frame robot; tablet tidak mengirim perintah peta/gerak.
 * Baterai & peta terakhir disimpan di localStorage agar tetap tampil setelah tablet restart (TIFA: IndexedDB).
 */
export interface Telemetry {
  battery: number | null;
  voltage: number | null;
  charging: boolean | null;
  batteryAt: number | null;
  mode: string | null;
  pose: { x: number; y: number; yaw: number; at: number } | null;
  trail: { x: number; y: number }[];
  map: { id: number | string | null; status: string; at: number } | null;
  mapping: { status: string; coverage: number | null; at: number } | null;
  lastFrameAt: number | null;
}

export const KEY_TELEMETRY = "nevo-hmi-telemetry";
const TRAIL_MAX = 150;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const idOf = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v !== "") ? v : null);

export function emptyTelemetry(): Telemetry {
  return { battery: null, voltage: null, charging: null, batteryAt: null, mode: null, pose: null, trail: [], map: null, mapping: null, lastFrameAt: null };
}

/** Pulihkan bagian yang disimpan (baterai terakhir + peta aktif). */
export function loadTelemetry(): Telemetry {
  const t = emptyTelemetry();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_TELEMETRY) ?? "{}");
    if (num(raw.battery) !== null) { t.battery = num(raw.battery); t.batteryAt = num(raw.batteryAt); t.voltage = num(raw.voltage); }
    if (raw.map && typeof raw.map === "object") t.map = { id: idOf(raw.map.id), status: String(raw.map.status ?? ""), at: num(raw.map.at) ?? 0 };
  } catch { /* abaikan */ }
  return t;
}

export function saveTelemetry(t: Telemetry) {
  try { localStorage.setItem(KEY_TELEMETRY, JSON.stringify({ battery: t.battery, batteryAt: t.batteryAt, voltage: t.voltage, map: t.map })); } catch { /* abaikan */ }
}

/** Persen baterai dari berbagai bentuk frame (BATTERY TIFA battery_percent, POSITION/READY battery). */
export function batteryOf(d: Record<string, unknown>): number | null {
  const v = num(d.battery_percent) ?? num(d.battery) ?? num(d.percentage);
  return v === null ? null : Math.max(0, Math.min(100, v));
}

export function reduceTelemetry(t: Telemetry, frame: unknown, now: number): Telemetry {
  if (!frame || typeof frame !== "object") return t;
  const { code, data } = frame as { code?: unknown; data?: unknown };
  if (typeof code !== "string" || !data || typeof data !== "object") return t;
  const d = data as Record<string, unknown>;
  let n: Telemetry = { ...t, lastFrameAt: now };

  const b = batteryOf(d);
  if (b !== null) {
    n = { ...n, battery: b, batteryAt: now, voltage: num(d.bus_voltage) ?? num(d.voltage) ?? n.voltage, charging: typeof d.charging === "boolean" ? d.charging : n.charging };
  }
  if (typeof d.mode === "string" && ["READY", "POSITION", "MAPPING_STATUS", "MODE"].includes(code)) n = { ...n, mode: d.mode };

  if (code === "POSITION") {
    const x = num(d.x), y = num(d.y);
    if (x !== null && y !== null) {
      const last = n.trail[n.trail.length - 1];
      const moved = !last || Math.hypot(last.x - x, last.y - y) > 0.05;
      n = { ...n, pose: { x, y, yaw: num(d.yaw) ?? 0, at: now }, trail: moved ? [...n.trail, { x, y }].slice(-TRAIL_MAX) : n.trail };
    }
  } else if (code === "ACK" && d.command_id === "MAP_SELECTED") {
    // ACK robot (LOADING → SUCCESS / galat); map_id disertakan bila ada, kalau tidak pakai id terakhir.
    n = { ...n, map: { id: idOf(d.map_id) ?? n.map?.id ?? null, status: String(d.status ?? ""), at: now } };
  } else if (code === "MAP_SELECTED" && idOf(d.map_id) !== null) {
    n = { ...n, map: { id: idOf(d.map_id), status: "DIPILIH", at: now } };
  } else if (code === "MAPPING_STATUS") {
    n = { ...n, mapping: { status: String(d.status ?? ""), coverage: num(d.coverage), at: now } };
  } else if (code === "ACK" && d.command_id === "MAPPING_START" && d.status === "STARTED") {
    n = { ...n, trail: [] };
  }
  return n;
}
