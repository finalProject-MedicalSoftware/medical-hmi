import type { Expression } from "../face/expressions";
import { parseBrief, type Brief } from "../meds/types";

/**
 * Mesin status HMI (murni, tanpa jaringan). Masukan = frame protokol robot NEVO/TIFA
 * `{code, data}` (lihat docs/untuk-dev-robotik/GERAK-PUTAR-DAN-SERAH-TERIMA.md).
 * Frame tak dikenal atau rusak diabaikan.
 */

export type RobotState =
  | "IDLE" | "TASK_RECEIVED" | "MOVING" | "ARRIVED" | "PRESENTING" | "IN_CALL" | "ROTATING"
  | "WAITING_PICKUP" | "COLLECTED" | "NOT_COLLECTED" | "STUCK" | "LOW_BATTERY" | "SLEEPING" | "ERROR";

export interface HmiState {
  state: RobotState;
  since: number; // waktu masuk state ini (ms)
  lastTaskAt: number; // waktu aktivitas tugas terakhir (dasar tidur)
  battery: number | null;
  sequence: number | null; // tujuan ke-n dalam manifest
  brief: Brief | null; // ringkasan obat tujuan ini (dititipkan di OP); dibuang saat robot berangkat/diam
}

export const SLEEP_AFTER_MS = 15 * 60_000;
export const LOW_BATTERY_PCT = 20;
/** Lama minimal wajah senang/sedih sebelum berganti "berjalan" lagi. */
const RESULT_HOLD_MS = 5_000;

const PHASES = new Set<RobotState>(["IDLE", "ARRIVED", "PRESENTING", "IN_CALL", "ROTATING", "WAITING_PICKUP", "COLLECTED", "NOT_COLLECTED"]);
const BUSY = new Set<RobotState>(["TASK_RECEIVED", "MOVING", "ARRIVED", "PRESENTING", "IN_CALL", "ROTATING", "WAITING_PICKUP", "STUCK"]);

export function initial(now: number): HmiState {
  return { state: "IDLE", since: now, lastTaskAt: now, battery: null, sequence: null, brief: null };
}

/** Data obat tidak boleh tersisa di layar saat robot berjalan/diam: dibuang ketika masuk state ini. */
const DROPS_BRIEF = new Set<RobotState>(["TASK_RECEIVED", "MOVING", "IDLE", "SLEEPING", "LOW_BATTERY"]);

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
    case "ROBOT_STUCK":
      next = to(next, "STUCK", now, { lastTaskAt: now });
      break;
    case "ERROR":
      next = to(next, "ERROR", now);
      break;
    case "READY":
      if (!BUSY.has(next.state)) next = to(next, "IDLE", now);
      break;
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
  if (s.state === "IDLE" && now - Math.max(s.since, s.lastTaskAt) >= SLEEP_AFTER_MS) return to(s, "SLEEPING", now);
  return s;
}

const EXPRESSION_OF: Record<RobotState, Expression> = {
  IDLE: "neutral", TASK_RECEIVED: "eager", MOVING: "focused", ARRIVED: "greeting", PRESENTING: "friendly",
  IN_CALL: "calling", ROTATING: "turning", WAITING_PICKUP: "waiting", COLLECTED: "happy", NOT_COLLECTED: "sad",
  STUCK: "confused", LOW_BATTERY: "tired", SLEEPING: "sleeping", ERROR: "concerned",
};

export function expressionFor(state: RobotState): Expression {
  return EXPRESSION_OF[state];
}

/** Layar koridor hanya wajah: nama/obat pasien baru boleh tampil di depan pasien. */
export function shouldShowPatientData(state: RobotState): boolean {
  return state === "ARRIVED" || state === "PRESENTING" || state === "WAITING_PICKUP";
}

export const STATE_LABELS: Record<RobotState, string> = {
  IDLE: "Diam", TASK_RECEIVED: "Menerima tugas", MOVING: "Berjalan", ARRIVED: "Tiba", PRESENTING: "Menyampaikan aturan pakai",
  IN_CALL: "Menelepon dokter", ROTATING: "Berputar", WAITING_PICKUP: "Menunggu obat diambil", COLLECTED: "Obat diambil",
  NOT_COLLECTED: "Obat tidak diambil", STUCK: "Tersangkut", LOW_BATTERY: "Baterai rendah", SLEEPING: "Tidur", ERROR: "Galat",
};
