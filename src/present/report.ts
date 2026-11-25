/**
 * Laporan interaksi HMI satu tujuan (frame `HMI_REPORT`, dikirim saat penjelasan selesai).
 * Gateway medical-ws meneruskannya ke Kafka + dashboard; tidak memuat nama, MRN, atau isi resep.
 */
export type IdentityMethod = "camera" | "keyboard" | "nurse_override" | "not_required";

export interface HmiReport {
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

export function newReport(sequence: number, required: boolean): HmiReport {
  return {
    sequence, arrivedAt: new Date().toISOString(), presentDoneAt: null,
    identity: { required, verified: !required, method: required ? null : "not_required", mismatches: 0 },
    allergyShown: false, replays: 0, notUnderstood: 0, doctorCalled: false,
    teachBack: { asked: false, correct: null }, scheduleQrShown: false,
  };
}

/** Payload frame: datar & kecil, hanya angka/boolean/enum. */
export function reportFrame(r: HmiReport): Record<string, unknown> {
  return { ...r, presentDoneAt: r.presentDoneAt ?? new Date().toISOString() };
}
