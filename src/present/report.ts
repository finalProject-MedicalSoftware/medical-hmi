/**
 * Laporan interaksi HMI satu tujuan (frame `HMI_REPORT`). Dikirim tiap ada perubahan dengan `revision` naik, dan sekali
 * lagi dengan `final: true` saat robot dilepas. Tidak memuat nama, MRN, atau isi resep.
 * Laporan disimpan di tablet sampai gateway membalas bahwa backend sudah menyimpannya (`HMI_REPORT_ACK`).
 */
export type IdentityMethod = "camera" | "keyboard" | "nurse_override" | "not_required";
/** HANDED_OVER = dikonfirmasi di tablet, bukan bukti fisik obat diterima. ABORTED = berakhir tanpa konfirmasi di tablet. */
export type ReportOutcome = "IN_PROGRESS" | "IDENTITY_BLOCKED" | "HANDED_OVER" | "NOT_COLLECTED" | "ABORTED";
export type HandOverMethod = "NURSE_MANUAL" | "WRISTBAND_RESCAN";
export type SkipMethod = "NURSE_SKIP" | "AUTO_NO_RESPONSE";

export interface HmiReport {
  missionId: string | null;
  revision: number;
  final: boolean;
  outcome: ReportOutcome;
  pickupMethod: HandOverMethod | SkipMethod | null;
  finishedAt: string | null;
  sequence: number;
  arrivedAt: string | null;
  presentDoneAt: string | null;
  identity: { required: boolean; verified: boolean; method: IdentityMethod | null; mismatches: number };
  allergyShown: boolean;
  replays: number;
  notUnderstood: number;
  doctorCalled: boolean;
  teachBack: { asked: boolean; correct: boolean | null };
  scheduleQrShown: boolean;
}

export function newReport(sequence: number, required: boolean, missionId: string | null = null): HmiReport {
  return {
    missionId, revision: 0, final: false, outcome: "IN_PROGRESS", pickupMethod: null, finishedAt: null,
    sequence, arrivedAt: new Date().toISOString(), presentDoneAt: null,
    identity: { required, verified: !required, method: required ? null : "not_required", mismatches: 0 },
    allergyShown: false, replays: 0, notUnderstood: 0, doctorCalled: false,
    teachBack: { asked: false, correct: null }, scheduleQrShown: false,
  };
}

/** Payload frame: salinan lepas, hanya angka/boolean/enum/waktu. */
export function reportFrame(r: HmiReport): Record<string, unknown> {
  return { ...r, identity: { ...r.identity }, teachBack: { ...r.teachBack } };
}

const KEY = "nevo-hmi-reports";
const KEEP_MS = 7 * 24 * 60 * 60_000;
const MAX_KEPT = 60;
interface Stored { report: HmiReport; acked: boolean; at: number }

function read(): Stored[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Stored[];
    return Array.isArray(v) ? v.filter((x) => typeof x?.report?.missionId === "string" && typeof x.report.revision === "number" && Date.now() - x.at < KEEP_MS) : [];
  } catch { return []; }
}
const write = (list: Stored[]) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_KEPT))); } catch { /* penyimpanan penuh: laporan tetap dikirim langsung */ } };

export function saveReport(r: HmiReport): void {
  write([...read().filter((x) => x.report.missionId !== r.missionId), { report: r, acked: false, at: Date.now() }]);
}
/** Laporan misi yang sama sebelum tablet termuat ulang. */
export const loadReport = (missionId: string): HmiReport | null => read().find((x) => x.report.missionId === missionId)?.report ?? null;
export const pendingReports = (): HmiReport[] => read().filter((x) => !x.acked).map((x) => x.report);
/** Balasan untuk revisi lama tidak menghapus antrean revisi yang lebih baru. */
export function ackReport(missionId: string, revision: number): void {
  write(read().map((x) => (x.report.missionId === missionId && x.report.revision <= revision ? { ...x, acked: true } : x)));
}
