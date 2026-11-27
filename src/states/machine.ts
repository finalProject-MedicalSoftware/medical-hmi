import type { Expression } from "../face/expressions";
import { parseBrief, type Brief } from "../meds/types";

/**
 * Mesin status HMI (murni, tanpa jaringan). Masukan = frame protokol robot NEVO/TIFA
 * `{code, data}` (lihat docs/untuk-dev-robotik/GERAK-PUTAR-DAN-SERAH-TERIMA.md).
 * Frame tak dikenal atau rusak diabaikan.
 */

export type RobotState =
  | "BOOTING" | "IDLE" | "TASK_RECEIVED" | "MOVING" | "ARRIVED" | "PRESENTING" | "IN_CALL" | "ROTATING"
  | "WAITING_PICKUP" | "COLLECTED" | "NOT_COLLECTED" | "STUCK" | "LOW_BATTERY" | "SLEEPING" | "ERROR" | "EMERGENCY_STOP";

/** Satu baris pemeriksaan kesiapan dari nevo_diagnostic_node (frame INIT `data.checks`). */
export interface InitCheck { id: string; label: string; state: string; required: boolean }
/**
 * Kesiapan sistem robot. Sumber frame (lewat nevo_ws_bridge → WS lokal 8765, sama untuk nevo.service/tifa-service = navigasi
 * dan nevo-mapping.service/tifa-mapping-service = pemetaan):
 *  - `INIT` dari nevo_diagnostic_node: `status` + `init_message` (versi robot saat ini), opsional `mode/elapsed_sec/timeout_sec/checks`
 *    (kontrak hmi.md §10.3, bila diagnostic diperbarui). Alur: "System boot started…" (masa tenggang, sekali) → "Grace period elapsed…"
 *    → "Checking system topics… elapsed N s." tiap detik → READY sekali / FAILED + alasan (robot lalu me-restart service).
 *  - `READY {mode}` dari nevo_robot_api tiap 5 dtk selama 90 dtk pertama → hanya mencatat mode, tidak memotong persiapan.
 */
export interface InitInfo {
  status: "INITIALIZING" | "READY" | "FAILED";
  /** BOOT = masa tenggang (layanan baru menyala), CHECK = memeriksa peta/posisi/sensor, lalu READY/FAILED. */
  stage: "BOOT" | "CHECK" | "READY" | "FAILED";
  message: string; mode: "NAVIGATION" | "MAPPING" | null; elapsedSec: number | null; timeoutSec: number | null; checks: InitCheck[];
  /** waktu frame INIT terakhir (ms) — dasar hitung detik lokal & deteksi basi. */
  at: number;
}

export interface HmiState {
  state: RobotState;
  since: number; // waktu masuk state ini (ms)
  lastTaskAt: number; // waktu aktivitas tugas terakhir (dasar tidur)
  battery: number | null;
  sequence: number | null; // tujuan ke-n dalam manifest
  brief: Brief | null; // ringkasan obat tujuan ini (dititipkan di OP); dibuang saat robot berangkat/diam
  init: InitInfo | null; // kesiapan sistem robot (layar persiapan)
  error: string | null; // pesan galat terakhir dari robot
}

const normMode = (v: unknown): InitInfo["mode"] => {
  const m = typeof v === "string" ? v.toUpperCase() : "";
  return m.startsWith("MAP") ? "MAPPING" : m.startsWith("NAV") ? "NAVIGATION" : null;
};
/** Label pasien-ramah untuk topik yang diperiksa diagnostic (urutan = urutan tampil). */
const TOPIC_LABEL: Record<string, string> = { map: "Peta ruangan", amcl: "Posisi robot di peta", odom: "Sensor gerak roda" };

function parseInit(d: Record<string, unknown>, prev: InitInfo | null, now: number): InitInfo | null {
  // status dinormalkan: nevo-app/tifa-app juga mengenal CHECKING_HARDWARE/CHECKING_SENSORS/ERROR
  const raw = typeof d.status === "string" ? d.status.toUpperCase() : "";
  const st: InitInfo["status"] | null = raw === "READY" ? "READY" : raw === "FAILED" || raw === "ERROR" ? "FAILED"
    : raw === "INITIALIZING" || raw.startsWith("CHECKING") ? "INITIALIZING" : null;
  if (!st) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const message = typeof d.init_message === "string" ? d.init_message : "";
  const mode = normMode(d.mode) ?? prev?.mode ?? null;
  // detik berjalan: field resmi, atau dari pesan "elapsed 42 s." / "readiness (12s)"
  const m = /elapsed\s+(\d+)|\((\d+)\s*s\)/i.exec(message);
  const elapsedSec = num(d.elapsed_sec) ?? (m ? Number(m[1] ?? m[2]) : null);
  const stage: InitInfo["stage"] = st === "READY" ? "READY" : st === "FAILED" ? "FAILED"
    : /boot started|waiting for grace/i.test(message) ? "BOOT" : "CHECK";
  const checks: InitCheck[] = Array.isArray(d.checks)
    ? d.checks.flatMap((c) => {
        if (!c || typeof c !== "object") return [];
        const o = c as Record<string, unknown>;
        if (typeof o.id !== "string" || typeof o.state !== "string") return [];
        return [{ id: o.id, label: typeof o.label === "string" ? o.label : o.id, state: o.state.toUpperCase(), required: o.required === true }];
      })
    : [];
  // tanpa `checks`: susun dari "waiting for: map amcl odom" (topik yang disebut = menunggu, sisanya = siap)
  const w = /waiting for:\s*([a-z ]*)/i.exec(message);
  if (!checks.length && w) {
    const waiting = new Set(w[1].trim().split(/\s+/).filter(Boolean));
    const ids = mode === "MAPPING" ? ["odom"] : ["map", "amcl", "odom"];
    ids.forEach((id) => checks.push({ id, label: TOPIC_LABEL[id], state: waiting.has(id) ? "WAIT" : "OK", required: true }));
  }
  return { status: st, stage, message, mode, elapsedSec, timeoutSec: num(d.timeout_sec), checks: checks.length ? checks : prev?.checks ?? [], at: now };
}

/** Persiapan tanpa frame INIT baru selama ini dianggap basi (link putus / READY terlewat). Masa tenggang boleh lebih sunyi. */
export const INIT_STALE_MS = 30_000;
const INIT_STALE_BOOT_MS = 120_000;
const initStale = (i: InitInfo | null, now: number) => !i || now - i.at > (i.stage === "BOOT" ? INIT_STALE_BOOT_MS : INIT_STALE_MS);

export const SLEEP_AFTER_MS = 15 * 60_000;
export const LOW_BATTERY_PCT = 20;
/** Lama minimal wajah senang/sedih sebelum berganti "berjalan" lagi. */
const RESULT_HOLD_MS = 5_000;

const PHASES = new Set<RobotState>(["IDLE", "ARRIVED", "PRESENTING", "IN_CALL", "ROTATING", "WAITING_PICKUP", "COLLECTED", "NOT_COLLECTED"]);
const BUSY = new Set<RobotState>(["TASK_RECEIVED", "MOVING", "ARRIVED", "PRESENTING", "IN_CALL", "ROTATING", "WAITING_PICKUP", "STUCK"]);

export function initial(now: number): HmiState {
  return { state: "IDLE", since: now, lastTaskAt: now, battery: null, sequence: null, brief: null, init: null, error: null };
}

/** Data obat tidak boleh tersisa di layar saat robot berjalan/diam: dibuang ketika masuk state ini. */
const DROPS_BRIEF = new Set<RobotState>(["TASK_RECEIVED", "MOVING", "IDLE", "SLEEPING", "LOW_BATTERY", "BOOTING", "EMERGENCY_STOP"]);

/**
 * Henti darurat (kontrak hmi.md §10.4): masuk dari state apa pun; selama aktif hanya STATUS/READY berikutnya
 * dari robot, atau "Selesai" perawat (frame lokal ESTOP_CLEAR, tidak dikirim ke robot), yang mengakhirinya.
 */
export const ESTOP_CLEAR = "ESTOP_CLEAR";
const ESTOP_EXIT = new Set(["STATUS", "READY", ESTOP_CLEAR]);

function to(s: HmiState, state: RobotState, now: number, patch: Partial<HmiState> = {}): HmiState {
  const changed = state !== s.state;
  return { ...s, ...patch, state, since: changed ? now : s.since, ...(changed && DROPS_BRIEF.has(state) ? { brief: null } : {}) };
}

export function reduce(s: HmiState, frame: unknown, now: number): HmiState {
  if (!frame || typeof frame !== "object") return s;
  const { code, data } = frame as { code?: unknown; data?: unknown };
  if (typeof code !== "string" || !data || typeof data !== "object") return s;
  const d = data as Record<string, unknown>;

  let next = s;
  if (typeof d.battery === "number" && Number.isFinite(d.battery)) next = { ...next, battery: d.battery };

  if (code === "EMERGENCY_STOP") {
    const reason = typeof d.reason === "string" ? d.reason : typeof d.message === "string" ? d.message : null;
    return to(next, "EMERGENCY_STOP", now, { error: reason });
  }
  if (next.state === "EMERGENCY_STOP") {
    if (!ESTOP_EXIT.has(code)) return next;
    return to(next, "IDLE", now, { error: null });
  }

  switch (code) {
    case "ACK":
      if (d.command_id === "OP" && d.status === "ENQUEUED") next = to(next, "TASK_RECEIVED", now, { lastTaskAt: now, sequence: null });
      break;
    case "POSITION":
      if (next.state === "TASK_RECEIVED" ||
          ((next.state === "COLLECTED" || next.state === "NOT_COLLECTED") && now - next.since >= RESULT_HOLD_MS)) {
        next = to(next, "MOVING", now, { lastTaskAt: now });
      }
      break;
    case "GOAL_COMPLETE":
      if (typeof d.sequence === "number" && d.sequence >= 1) next = to(next, "ARRIVED", now, { sequence: d.sequence, lastTaskAt: now });
      break;
    case "PHASE":
      if (typeof d.phase === "string" && PHASES.has(d.phase as RobotState)) {
        next = to(next, d.phase as RobotState, now, {
          lastTaskAt: now, ...(typeof d.sequence === "number" ? { sequence: d.sequence } : {}),
        });
      }
      break;
    case "BRIEF": {
      const brief = parseBrief(d);
      if (brief) next = { ...next, brief, sequence: brief.sequence };
      break;
    }
    case "INIT": {
      // nevo_diagnostic_node: INITIALIZING → layar persiapan; READY → siap; FAILED → galat dengan alasan.
      const init = parseInit(d, next.init, now);
      if (!init) break;
      next = { ...next, init };
      if (init.status === "INITIALIZING" && !BUSY.has(next.state)) next = to(next, "BOOTING", now);
      else if (init.status === "READY" && (next.state === "BOOTING" || next.state === "ERROR")) next = to(next, "IDLE", now, { error: null });
      else if (init.status === "FAILED") next = to(next, "ERROR", now, { error: init.message || "Sistem robot gagal siap" });
      break;
    }
    case "ROBOT_STUCK":
      next = to(next, "STUCK", now, { lastTaskAt: now });
      break;
    case "ERROR":
      next = to(next, "ERROR", now, { error: typeof d.error_message === "string" ? d.error_message : typeof d.error_code === "string" ? d.error_code : null });
      break;
    case "READY": {
      // nevo_robot_api: stack hidup + mode. Selama diagnostic masih memeriksa (frame INIT segar), layar persiapan tetap.
      const mode = normMode(d.mode);
      if (mode && next.init) next = { ...next, init: { ...next.init, mode } };
      else if (mode) next = { ...next, init: { status: "READY", stage: "READY", message: "", mode, elapsedSec: null, timeoutSec: null, checks: [], at: 0 } };
      const checking = next.state === "BOOTING" && next.init?.status === "INITIALIZING" && !initStale(next.init, now);
      if (!BUSY.has(next.state) && !checking) next = to(next, "IDLE", now, { error: null });
      break;
    }
    default:
      return next === s ? s : next;
  }

  // Baterai hanya mengubah wajah saat robot tidak bertugas.
  if (next.battery !== null) {
    if ((next.state === "IDLE" || next.state === "SLEEPING" || next.state === "ERROR") && next.battery < LOW_BATTERY_PCT) next = to(next, "LOW_BATTERY", now);
    else if (next.state === "LOW_BATTERY" && next.battery >= LOW_BATTERY_PCT) next = to(next, "IDLE", now);
  }
  return next;
}

/** Dipanggil berkala (mis. tiap detik) untuk transisi berbasis waktu. */
export function tick(s: HmiState, now: number): HmiState {
  if (s.state === "BOOTING" && initStale(s.init, now)) return to(s, "IDLE", now);
  if (s.state === "IDLE" && now - Math.max(s.since, s.lastTaskAt) >= SLEEP_AFTER_MS) return to(s, "SLEEPING", now);
  return s;
}

const EXPRESSION_OF: Record<RobotState, Expression> = {
  BOOTING: "focused", IDLE: "neutral", TASK_RECEIVED: "eager", MOVING: "focused", ARRIVED: "greeting", PRESENTING: "friendly",
  IN_CALL: "calling", ROTATING: "turning", WAITING_PICKUP: "waiting", COLLECTED: "happy", NOT_COLLECTED: "sad",
  STUCK: "confused", LOW_BATTERY: "tired", SLEEPING: "sleeping", ERROR: "concerned", EMERGENCY_STOP: "concerned",
};

export function expressionFor(state: RobotState): Expression {
  return EXPRESSION_OF[state];
}

/** Layar koridor hanya wajah: nama/obat pasien baru boleh tampil di depan pasien. */
export function shouldShowPatientData(state: RobotState): boolean {
  return state === "ARRIVED" || state === "PRESENTING" || state === "WAITING_PICKUP";
}

export const STATE_LABELS: Record<RobotState, string> = {
  BOOTING: "Menyiapkan sistem", IDLE: "Diam", TASK_RECEIVED: "Menerima tugas", MOVING: "Berjalan", ARRIVED: "Tiba", PRESENTING: "Menyampaikan aturan pakai",
  IN_CALL: "Menelepon dokter", ROTATING: "Berputar", WAITING_PICKUP: "Menunggu obat diambil", COLLECTED: "Obat diambil",
  NOT_COLLECTED: "Obat tidak diambil", STUCK: "Tersangkut", LOW_BATTERY: "Baterai rendah", SLEEPING: "Tidur", ERROR: "Galat",
  EMERGENCY_STOP: "Berhenti darurat",
};
