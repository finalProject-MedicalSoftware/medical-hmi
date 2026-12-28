import type { Expression } from "../face/expressions";
import { parseBrief, type Brief } from "../meds/types";

/**
 * Mesin status HMI (murni, tanpa jaringan). Masukan = frame protokol robot NEVO/TIFA
 * `{code, data}` (lihat docs/untuk-dev-robotik/GERAK-PUTAR-DAN-SERAH-TERIMA.md).
 * Frame tak dikenal atau rusak diabaikan.
 */

export type RobotState =
  | "BOOTING" | "IDLE" | "TASK_RECEIVED" | "MOVING" | "ARRIVED" | "PRESENTING" | "IN_CALL" | "ROTATING"
  | "WAITING_PICKUP" | "COLLECTED" | "NOT_COLLECTED" | "STUCK" | "LOW_BATTERY" | "SLEEPING" | "ERROR" | "EMERGENCY_STOP"
  | "MAPPING";

/** Titik yang ditandai saat mapping (ACK MAPPING_FLAG FLAGGED; label dari gateway bila ada, pose dari POSITION terakhir). */
export interface MapFlag { n: number; label: string | null; x: number | null; y: number | null; at: number }
/** Sesi pemetaan: `active` = robot sedang/akan mapping (ACK START → true, ACK STOP → false). */
export interface MappingInfo { active: boolean; startedAt: number; flags: MapFlag[]; pose: { x: number; y: number; yaw: number } | null; coverage: number | null }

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
  mapping: MappingInfo | null; // sesi pemetaan (layar MAPPING)
  route: RouteStop[] | null; // daftar ruangan tujuan misi ini (frame ROUTE dari backend); hanya kode ruangan, bukan data pasien
  /** Henti darurat dikunci gateway: hanya operator (web) yang melepas; tombol perawat tidak menutup layar merah. */
  estopLatched: boolean;
  /** Pelayanan pasien yang terpotong henti darurat; tidak ditampilkan, dipulihkan setelah kunci dilepas. */
  resume: { state: RobotState; brief: Brief | null; sequence: number | null; skip: HmiState["skip"]; at: number } | null;
  /** Pasien dilewati perawat: `goal` = nomor goal robot yang harus dilepas, `ready` = robot sudah menunggu di goal itu,
   *  `held` = terpotong henti darurat atau tablet baru menyala lagi, tunggu perawat menekan lagi. */
  skip: { goal: number; ready: boolean; held?: boolean; missionId?: string } | null;
  /** Misi yang baru dilepas tablet ini: catatan gateway yang tertinggal tidak boleh menampilkan obatnya lagi. */
  released: { missionId: string; at: number } | null;
}

/** Satu tujuan dalam manifest: `sequence` sama dengan nomor GOAL_COMPLETE saat robot tiba. */
export interface RouteStop { sequence: number; room: string }

const MAX_ROUTE_STOPS = 24;
const MAX_ROOM_LEN = 40;

/** Frame ROUTE tidak tepercaya: buang entri tak valid, bersihkan karakter kontrol, batasi jumlah dan panjang. */
export function parseRoute(d: Record<string, unknown>): RouteStop[] | null {
  if (!Array.isArray(d.stops)) return null;
  const stops: RouteStop[] = [];
  for (const raw of d.stops.slice(0, MAX_ROUTE_STOPS)) {
    if (!raw || typeof raw !== "object") continue;
    const { sequence, room } = raw as Record<string, unknown>;
    if (typeof sequence !== "number" || !Number.isInteger(sequence) || sequence < 1 || typeof room !== "string") continue;
    // eslint-disable-next-line no-control-regex
    const clean = room.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_ROOM_LEN);
    if (clean) stops.push({ sequence, room: clean });
  }
  return stops.length ? stops.sort((a, b) => a.sequence - b.sequence) : null;
}

/** Tujuan yang sedang ditempuh: tujuan pertama yang urutannya melewati tujuan terakhir yang sudah tiba. Hanya saat berjalan. */
export function currentDestination(h: HmiState): { room: string; index: number; total: number } | null {
  if (h.state !== "MOVING" || !h.route) return null;
  const idx = h.route.findIndex((s) => s.sequence > (h.sequence ?? 0));
  return idx < 0 ? null : { room: h.route[idx].room, index: idx + 1, total: h.route.length };
}

/** Mode tujuan setelah ACK MAPPING_START/STOP; INIT berikutnya (tanpa mode) mewarisinya. */
const targetMode = (init: InitInfo | null, mode: NonNullable<InitInfo["mode"]>): InitInfo =>
  init ? { ...init, mode } : { status: "READY", stage: "READY", message: "", mode, elapsedSec: null, timeoutSec: null, checks: [], at: 0 };

const MAP_LOADING = "Robot memuat peta";
/** Persiapan sementara sejak ACK mulai/henti mapping, sebelum INIT pertama robot tiba. */
const restartInit = (mode: NonNullable<InitInfo["mode"]>, now: number): InitInfo =>
  ({ status: "INITIALIZING", stage: "BOOT", message: "Robot memulai ulang", mode, elapsedSec: null, timeoutSec: null, checks: [], at: now });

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
  return { state: "IDLE", since: now, lastTaskAt: now, battery: null, sequence: null, brief: null, init: null, error: null, mapping: null, route: null, estopLatched: false, resume: null, skip: null, released: null };
}

/** Rute dibuang saat robot kembali diam/tidur/mulai ulang: tidak boleh bocor ke misi berikutnya. */
const DROPS_ROUTE = new Set<RobotState>(["IDLE", "SLEEPING", "BOOTING", "MAPPING", "EMERGENCY_STOP"]);

/** Data obat tidak boleh tersisa di layar saat robot berjalan/diam: dibuang ketika masuk state ini. */
const DROPS_BRIEF = new Set<RobotState>(["TASK_RECEIVED", "MOVING", "IDLE", "SLEEPING", "LOW_BATTERY", "BOOTING", "EMERGENCY_STOP", "MAPPING"]);
const freshMapping = (now: number): MappingInfo => ({ active: true, startedAt: now, flags: [], pose: null, coverage: null });
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Henti darurat (kontrak hmi.md §10.4): masuk dari state apa pun; selama aktif hanya reset dari web (ESTOP_RESET /
 * ACK ESTOP_RESET RESET) atau "Selesai" perawat (frame lokal ESTOP_CLEAR, tidak dikirim ke robot) yang mengakhirinya.
 */
export const ESTOP_CLEAR = "ESTOP_CLEAR";
// ESTOP_RESET: diumumkan gateway saat operator menekan "Reset E-stop" di web. Robot asli tidak me-restart stack
// saat E-stop/reset (belum ada handler; hanya TELEOP nol + INTERRUPT), jadi tidak ada INIT: langsung kembali ke wajah biasa.
// READY/STATUS sengaja TIDAK mengakhiri henti darurat: robot_api mengirim READY berkala (tiap 5 dtk) sehingga
// layar merah hilang sendiri sebelum operator me-reset. Keluar hanya lewat reset eksplisit (web) atau "Selesai" perawat.
const ESTOP_EXIT = new Set([ESTOP_CLEAR, "ESTOP_RESET"]);
/** Frame lokal (tidak dikirim ke robot): perawat melewati pasien ini / robot sudah dilepas ke tujuan berikutnya. */
export const SKIP_STOP = "SKIP_STOP", SKIP_DONE = "SKIP_DONE";

/** State sesudah henti darurat: mulai lagi dari awal penjelasan (scan ulang), kecuali obat memang sudah siap diambil. */
const RESUME_AS: Partial<Record<RobotState, RobotState>> = {
  ARRIVED: "ARRIVED", PRESENTING: "ARRIVED", IN_CALL: "ARRIVED", ROTATING: "ROTATING", WAITING_PICKUP: "WAITING_PICKUP", COLLECTED: "WAITING_PICKUP",
};
/** Setelah selama ini, keadaan di samping pasien dianggap sudah berubah: jangan tampilkan lagi obatnya. */
export const RESUME_MAX_MS = 30 * 60_000;
/** Lama catatan gateway untuk misi yang baru dilepas diabaikan: jeda "Terima kasih" + pengiriman ulang PICKUP_CONFIRM (3 menit). */
export const RELEASED_GRACE_MS = 200_000;

function enterEstop(s: HmiState, now: number, reason: string | null, latched: boolean): HmiState {
  if (s.state === "EMERGENCY_STOP") return { ...s, error: reason ?? s.error, estopLatched: latched || s.estopLatched };
  const back = s.skip ? "NOT_COLLECTED" : RESUME_AS[s.state];
  const resume = back ? { state: back, brief: s.brief, sequence: s.sequence, skip: s.skip, at: now } : null;
  return to(s, "EMERGENCY_STOP", now, { error: reason, estopLatched: latched, resume, skip: null, ...(resume ? { released: null } : {}) });
}

/** Robot bisa saja baru sampai/selesai berputar saat STOP ditekan: layar tetap merah, tetapi posisinya dicatat. */
function trackDuringEstop(s: HmiState, code: string, d: Record<string, unknown>, now: number): HmiState {
  const r = s.resume;
  if (code === "ACK" && d.command_id === "INTERRUPT_CONFIRM" && d.status === "RETURNING_HOME") return { ...s, resume: null };
  if (code === "BRIEF" && r) {
    const brief = parseBrief(d);
    return brief && !sameMission(brief, r.brief) ? { ...s, resume: { ...r, brief, sequence: brief.sequence } } : s;
  }
  if (code === "HMI_RESUME") {
    if (d.phase === "MOVING" || justReleased(s, d, now)) return s;
    const p = fromGateway(d);
    if (!p) return s;
    if (r && typeof d.missionId === "string" && d.missionId === (r.brief?.missionId ?? r.skip?.missionId)) {
      if (r.skip) return d.phase === "WAITING_PICKUP" ? { ...s, resume: { ...r, skip: { ...r.skip, ready: true } } } : s;
      return ahead(r.state, d.phase) ? { ...s, resume: { ...r, state: d.phase as RobotState } } : s;
    }
    return { ...s, resume: { ...p, at: now } };
  }
  if (code !== "GOAL_COMPLETE" || typeof d.sequence !== "number" || d.sequence < 1) return s;
  if (r?.skip && d.sequence === r.skip.goal) return { ...s, resume: { ...r, skip: { ...r.skip, ready: true } } };
  if (r && d.sequence === r.brief?.rotateSequence) return { ...s, resume: { ...r, state: "WAITING_PICKUP" } };
  return { ...s, resume: { state: "ARRIVED", brief: null, sequence: d.sequence, skip: null, at: now } };
}

function exitEstop(s: HmiState, now: number): HmiState {
  const done = { error: null, estopLatched: false, resume: null, lastTaskAt: now };
  const r = s.resume;
  if (!r) return to(s, s.mapping?.active ? "MAPPING" : "IDLE", now, done);
  // Melepas henti darurat tidak boleh menggerakkan robot: pelepasan ke tujuan berikutnya menunggu perawat (held).
  if (r.skip) return to(s, "NOT_COLLECTED", now, { ...done, sequence: r.sequence, skip: { ...r.skip, held: true } });
  if (now - r.at <= RESUME_MAX_MS) return to(s, r.state, now, { ...done, brief: r.brief, sequence: r.sequence });
  // Terlalu lama: data obat dibuang, tetapi robot masih menunggu di bed, jadi perawat tetap punya jalan keluar.
  const rotate = r.brief?.rotateSequence;
  const goal = rotate ?? r.sequence ?? 1;
  return to(s, "NOT_COLLECTED", now, { ...done, sequence: r.sequence, skip: { goal, ready: !rotate || r.state === "WAITING_PICKUP", held: true, missionId: r.brief?.missionId } });
}

const sameMission = (a: Brief, b: Brief | null | undefined) => !!a.missionId && a.missionId === b?.missionId;
const justReleased = (s: HmiState, d: Record<string, unknown>, now: number) =>
  !!s.released && s.released.missionId === d.missionId && now - s.released.at < RELEASED_GRACE_MS;
const BEDSIDE_RANK: Partial<Record<string, number>> = { ARRIVED: 0, PRESENTING: 0, IN_CALL: 0, ROTATING: 1, WAITING_PICKUP: 2 };
/** Fase di samping pasien hanya boleh maju: catatan gateway bisa lebih lama daripada layar ini. */
const ahead = (from: string, phase: unknown) => {
  const a = BEDSIDE_RANK[from], b = typeof phase === "string" ? BEDSIDE_RANK[phase] : undefined;
  return a !== undefined && b !== undefined && b > a;
};

/** Catatan gateway → layar. Tanpa data obat atau fase tidak pasti = "Menunggu perawat": robot hanya dilepas oleh perawat. */
function fromGateway(d: Record<string, unknown>): Pick<HmiState, "brief" | "sequence" | "skip"> & { state: RobotState } | null {
  const sequence = num(d.sequence);
  if (sequence === null) return null;
  const rotate = num(d.rotateSequence);
  const brief = d.held === true ? null : parseBrief(d.brief);
  if (brief && (d.phase === "ARRIVED" || d.phase === "ROTATING" || d.phase === "WAITING_PICKUP")) return { state: d.phase, brief, sequence, skip: null };
  const missionId = typeof d.missionId === "string" ? d.missionId : undefined;
  return { state: "NOT_COLLECTED", brief: null, sequence, skip: { goal: rotate ?? sequence, ready: rotate === null || d.phase === "WAITING_PICKUP", held: true, missionId } };
}

/** HMI_RESUME: tablet baru tersambung (menyala ulang, termuat ulang, atau link sempat putus) dan robot masih bertugas. */
function resumeFromGateway(s: HmiState, d: Record<string, unknown>, now: number): HmiState {
  if (d.phase === "MOVING") return s.state === "IDLE" || s.state === "SLEEPING" ? to(s, "MOVING", now, { sequence: num(d.sequence), lastTaskAt: now }) : s;
  if (justReleased(s, d, now)) return s;
  if (typeof d.missionId === "string" && d.missionId === (s.brief?.missionId ?? s.skip?.missionId)) {
    if (s.skip) return d.phase === "WAITING_PICKUP" && !s.skip.ready ? { ...s, skip: { ...s.skip, ready: true } } : s;
    return ahead(s.state, d.phase) ? to(s, d.phase as RobotState, now, { lastTaskAt: now }) : s;
  }
  const p = fromGateway(d);
  return p ? to(s, p.state, now, { brief: p.brief, sequence: p.sequence, skip: p.skip, lastTaskAt: now }) : s;
}

function to(s: HmiState, state: RobotState, now: number, patch: Partial<HmiState> = {}): HmiState {
  const changed = state !== s.state;
  return { ...s, ...patch, state, since: changed ? now : s.since, ...(changed && DROPS_BRIEF.has(state) ? { brief: null } : {}), ...(changed && DROPS_ROUTE.has(state) ? { route: null } : {}) };
}

export function reduce(s: HmiState, frame: unknown, now: number): HmiState {
  if (!frame || typeof frame !== "object") return s;
  const { code, data } = frame as { code?: unknown; data?: unknown };
  if (typeof code !== "string" || !data || typeof data !== "object") return s;
  const d = data as Record<string, unknown>;

  let next = s;
  // baterai: `battery` (NEVO) atau `battery_percent` (frame BATTERY pola TIFA/cloud_upload)
  const bat = typeof d.battery === "number" ? d.battery : d.battery_percent;
  if (typeof bat === "number" && Number.isFinite(bat)) next = { ...next, battery: bat };

  if (code === "EMERGENCY_STOP" || (code === "ACK" && d.command_id === "EMERGENCY_STOP" && d.status === "STOPPED")) {
    const reason = typeof d.reason === "string" ? d.reason : typeof d.message === "string" ? d.message : null;
    return enterEstop(next, now, reason, d.latched === true);
  }
  // Denyut gateway membawa status kunci: menyelaraskan tablet yang sempat terputus saat stop/reset terjadi.
  if (code === "ROBOT_PRESENCE" && typeof d.estop_latched === "boolean") {
    if (d.estop_latched) return enterEstop(next, now, null, true);
    return next.state === "EMERGENCY_STOP" && next.estopLatched ? exitEstop(next, now) : next;
  }
  if (next.state === "EMERGENCY_STOP") {
    const resetAck = code === "ACK" && d.command_id === "ESTOP_RESET" && d.status === "RESET";
    if (!ESTOP_EXIT.has(code) && !resetAck) return trackDuringEstop(next, code, d, now);
    if (code === ESTOP_CLEAR && next.estopLatched) return next; // hanya operator yang melepas kunci gateway
    return exitEstop(next, now);
  }

  switch (code) {
    case "ACK":
      if (d.command_id === "OP" && d.status === "ENQUEUED") next = to(next, "TASK_RECEIVED", now, { lastTaskAt: now, sequence: null, route: null, skip: null });
      // Operator memulangkan robot setelah interupsi/henti darurat: pelayanan di bed ini berakhir.
      else if (d.command_id === "INTERRUPT_CONFIRM" && d.status === "RETURNING_HOME") next = to(next, "MOVING", now, { lastTaskAt: now, route: null, skip: null });
      // Robot tersangkut kembali IDLE dan menunggu perintah; MOVE baru (mis. pulang) berarti sudah ditangani.
      else if (d.command_id === "MOVE" && d.status === "ACCEPTED" && next.state === "STUCK") next = to(next, "MOVING", now, { lastTaskAt: now });
      else if (d.command_id === "MAPPING_START" && d.status === "STARTED") {
        // robot me-restart stack ke mapping (INIT berikutnya → BOOTING), kecuali sudah mapping.
        // INIT restart tidak membawa `mode` → catat mode TUJUAN di sini agar layar persiapan tidak memakai mode lama.
        const restarts = !next.mapping?.active;
        next = { ...next, mapping: next.mapping?.active ? next.mapping : freshMapping(now), init: restarts ? restartInit("MAPPING", now) : targetMode(next.init, "MAPPING") };
        // Layar persiapan langsung muncul; INIT asli baru datang setelah robot menyambung lagi (bisa belasan detik).
        if (restarts && !BUSY.has(next.state)) next = to(next, "BOOTING", now);
      } else if (d.command_id === "MAPPING_STOP" && d.status === "STOPPED") {
        next = { ...next, mapping: next.mapping ? { ...next.mapping, active: false } : null, init: restartInit("NAVIGATION", now) };
        if (!BUSY.has(next.state)) next = to(next, "BOOTING", now);
      } else if (d.command_id === "MAP_SELECTED" && d.status === "LOADING") {
        // robot memuat peta baru dan me-restart navigasi (±30 dtk): tampilkan persiapan sampai SUCCESS
        if (!BUSY.has(next.state)) {
          next = { ...next, init: { ...restartInit("NAVIGATION", now), message: MAP_LOADING } };
          next = to(next, "BOOTING", now);
        }
      } else if (d.command_id === "MAP_SELECTED" && d.status !== "LOADING" && next.state === "BOOTING" && next.init?.message === MAP_LOADING) {
        next = to(next, next.mapping?.active ? "MAPPING" : "IDLE", now, { error: null });
      } else if (d.command_id === "MAPPING_FLAG" && d.status === "FLAGGED") {
        const m = next.mapping ?? freshMapping(now);
        const label = typeof d.goal_name === "string" && d.goal_name ? d.goal_name : typeof d.label === "string" && d.label ? d.label : null;
        const flag: MapFlag = { n: m.flags.length + 1, label, x: num(d.x) ?? m.pose?.x ?? null, y: num(d.y) ?? m.pose?.y ?? null, at: now };
        next = { ...next, mapping: { ...m, flags: [...m.flags, flag].slice(-50) } };
        if (!BUSY.has(next.state) && next.state !== "MAPPING") next = to(next, "MAPPING", now);
      }
      break;
    case "MAPPING_STATUS": {
      // slam_supervisor hanya jalan di stack mapping → robot sedang memetakan
      const m = next.mapping ?? freshMapping(now);
      const mode = normMode(d.mode);
      if (mode === "NAVIGATION" || (typeof d.mode === "string" && /^IDLE$/i.test(d.mode))) { if (next.state === "MAPPING") next = to(next, "IDLE", now, { mapping: { ...m, active: false } }); break; }
      next = { ...next, mapping: { ...m, active: true, coverage: num(d.coverage) ?? m.coverage } };
      if (!BUSY.has(next.state) && next.state !== "MAPPING") next = to(next, "MAPPING", now);
      break;
    }
    case "POSITION":
      if (next.mapping && num(d.x) !== null && num(d.y) !== null) next = { ...next, mapping: { ...next.mapping, pose: { x: num(d.x)!, y: num(d.y)!, yaw: num(d.yaw) ?? 0 } } };
      if (typeof d.mode === "string" && !BUSY.has(next.state)) {
        // fake-robot/robot yang menyertakan mode di POSITION
        if (normMode(d.mode) === "MAPPING" && next.state !== "MAPPING" && next.state !== "BOOTING") next = to(next, "MAPPING", now, { mapping: next.mapping?.active ? next.mapping : freshMapping(now) });
        else if (normMode(d.mode) !== "MAPPING" && next.state === "MAPPING") next = to(next, "IDLE", now);
      }
      if (next.state === "TASK_RECEIVED" ||
          (!next.skip && (next.state === "COLLECTED" || next.state === "NOT_COLLECTED") && now - next.since >= RESULT_HOLD_MS)) {
        next = to(next, "MOVING", now, { lastTaskAt: now });
      }
      break;
    case "GOAL_COMPLETE":
      // goal kedua di bed yang sama = robot selesai berputar, bukan tiba lagi
      if (next.skip && d.sequence === next.skip.goal) next = { ...next, skip: { ...next.skip, ready: true } };
      else if (typeof d.sequence === "number" && d.sequence === next.brief?.rotateSequence) {
        if (next.state === "ROTATING") next = to(next, "WAITING_PICKUP", now, { lastTaskAt: now });
      } else if (typeof d.sequence === "number" && d.sequence >= 1) {
        // Tiba di bed lain: obat pasien sebelumnya tidak boleh tampil selama BRIEF baru belum datang.
        const b = next.brief;
        const mine = b && d.sequence === (b.rotateSequence ? b.rotateSequence - 1 : b.sequence);
        next = to(next, "ARRIVED", now, { sequence: d.sequence, lastTaskAt: now, skip: null, ...(mine ? {} : { brief: null }) });
      }
      break;
    case "PHASE":
      if (typeof d.phase === "string" && PHASES.has(d.phase as RobotState)) {
        next = to(next, d.phase as RobotState, now, {
          lastTaskAt: now, ...(typeof d.sequence === "number" ? { sequence: d.sequence } : {}),
          ...(d.phase === "COLLECTED" && next.brief?.missionId ? { released: { missionId: next.brief.missionId, at: now } } : {}),
        });
      }
      break;
    case SKIP_STOP:
      // tanpa nama/obat di layar: orang yang salah tidak boleh diarahkan ke tempat obat
      next = to(next, "NOT_COLLECTED", now, { brief: null, lastTaskAt: now, skip: typeof d.goal === "number" ? { goal: d.goal, ready: d.ready === true, missionId: next.brief?.missionId ?? next.skip?.missionId } : null });
      break;
    case SKIP_DONE:
      next = { ...next, skip: null, since: now, ...(next.skip?.missionId ? { released: { missionId: next.skip.missionId, at: now } } : {}) };
      break;
    case "ROUTE": {
      // backend → gateway → tablet hasil pairing: ruangan tujuan tiap urutan (ditampilkan saat MOVING)
      const route = parseRoute(d);
      if (route) next = { ...next, route };
      break;
    }
    case "BRIEF": {
      const brief = parseBrief(d);
      // BRIEF misi yang sama dikirim ulang: objek lama dipertahankan agar penjelasan dan scan gelang tidak mulai dari awal
      if (brief && !sameMission(brief, next.brief)) next = { ...next, brief, sequence: brief.sequence };
      break;
    }
    case "HMI_RESUME":
      next = resumeFromGateway(next, d, now);
      break;
    case "INIT": {
      // nevo_diagnostic_node: INITIALIZING → layar persiapan; READY → siap; FAILED → galat dengan alasan.
      const init = parseInit(d, next.init, now);
      if (!init) break;
      next = { ...next, init };
      if (init.status === "INITIALIZING" && !BUSY.has(next.state)) next = to(next, "BOOTING", now);
      else if (init.status === "READY" && (next.state === "BOOTING" || next.state === "ERROR")) next = to(next, next.mapping?.active ? "MAPPING" : "IDLE", now, { error: null });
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
      if (mode === "MAPPING") next = { ...next, mapping: next.mapping?.active ? next.mapping : freshMapping(now) };
      else if (mode === "NAVIGATION" && next.mapping?.active) next = { ...next, mapping: { ...next.mapping, active: false } };
      // READY berkala tidak boleh memotong layar "Terima kasih" (robot pulang setelah layar itu selesai)
      if (!BUSY.has(next.state) && next.state !== "COLLECTED" && !(next.state === "NOT_COLLECTED" && next.skip) && !checking) next = to(next,mode === "MAPPING" ? "MAPPING" : "IDLE", now, { error: null });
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
  MAPPING: "focused",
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
  IN_CALL: "Bicara dengan perawat", ROTATING: "Berputar", WAITING_PICKUP: "Menunggu obat diambil", COLLECTED: "Obat diambil",
  NOT_COLLECTED: "Obat tidak diambil", STUCK: "Tersangkut", LOW_BATTERY: "Baterai rendah", SLEEPING: "Tidur", ERROR: "Galat",
  EMERGENCY_STOP: "Berhenti darurat", MAPPING: "Memetakan ruangan",
};
