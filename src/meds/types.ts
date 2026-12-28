/** Ringkasan obat untuk satu tujuan (frame BRIEF; bentuk = items[] kontrak SIMRS, tanpa nama pasien). */

export type MealTiming = "ANYTIME" | "BEFORE_MEAL" | "AFTER_MEAL" | "WITH_MEAL";
export type Route = "ORAL" | "CHEW" | "DISSOLVE" | "DROPS" | "TOPICAL" | "INHALE" | "INJECTION";
export type Handling = "NONE" | "COLD_CHAIN" | "CONTROLLED" | "HIGH_ALERT";

export interface Dose {
  amount: number;
  unit: string;
  timesPerDay: number;
  mealTiming: MealTiming;
  durationDays: number | null;
  route: Route;
  note: string | null;
}

export interface BriefItem {
  name: string;
  quantity: number;
  unit: string;
  instructions: string;
  dose: Dose | null; // null = resep lama: pakai teks `instructions`
  handling: Handling;
}

/**
 * Identitas & keselamatan pasien (SIMRS `hmi.patient`, dititipkan backend di OP.tray_tasks[].brief).
 * Tanpa nama lengkap/MRN: hanya hash MRN untuk mencocokkan scan gelang, inisial, dan alergi.
 */
export interface BriefPatient { mrnHash: string; initials: string; allergies: string[] }

/** Letak obat di robot: tray 1 = atas, tray 2 = bawah; kompartemen 1–6 dari kiri ke kanan. 1 pasien = 1 kompartemen. */
export interface BriefPlacement { tray: number; compartment: number }

export interface Brief {
  sequence: number;
  /** Kunci misi dari backend: laporan dan pemulihan tablet memakai ini, karena `sequence` berulang antar misi. */
  missionId?: string;
  /** Nomor goal putar 180° milik bed ini; tidak ada = robot tidak berputar. */
  rotateSequence?: number;
  items: BriefItem[];
  placement?: BriefPlacement;
  /** Opsional (BRIEF lama tidak punya): tanpa ini langkah scan gelang dilewati. */
  patient?: BriefPatient;
  /** URL jadwal minum obat untuk keluarga (bertoken, dari SIMRS); ditampilkan sebagai QR di akhir. */
  scheduleUrl?: string;
}

function parsePatient(p: unknown): BriefPatient | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as Record<string, unknown>;
  if (typeof o.mrnHash !== "string" || !/^[0-9a-fA-F]{64}$/.test(o.mrnHash)) return undefined;
  return {
    mrnHash: o.mrnHash.toLowerCase(),
    initials: typeof o.initials === "string" ? o.initials.slice(0, 12) : "",
    allergies: Array.isArray(o.allergies) ? o.allergies.filter((a): a is string => typeof a === "string" && a.trim() !== "").map((a) => a.trim()).slice(0, 10) : [],
  };
}

const MEALS = ["ANYTIME", "BEFORE_MEAL", "AFTER_MEAL", "WITH_MEAL"];
const ROUTES = ["ORAL", "CHEW", "DISSOLVE", "DROPS", "TOPICAL", "INHALE", "INJECTION"];
const HANDLING = ["NONE", "COLD_CHAIN", "CONTROLLED", "HIGH_ALERT"];
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function parseDose(d: unknown): Dose | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (!isNum(o.amount) || o.amount <= 0 || !isNum(o.timesPerDay) || o.timesPerDay < 1 || typeof o.unit !== "string") return null;
  return {
    amount: o.amount,
    unit: o.unit,
    timesPerDay: Math.min(6, Math.round(o.timesPerDay)),
    mealTiming: (MEALS.includes(o.mealTiming as string) ? o.mealTiming : "ANYTIME") as MealTiming,
    durationDays: isNum(o.durationDays) && o.durationDays > 0 ? Math.round(o.durationDays) : null,
    route: (ROUTES.includes(o.route as string) ? o.route : "ORAL") as Route,
    note: typeof o.note === "string" && o.note.trim() ? o.note.trim() : null,
  };
}

/** Validasi longgar frame BRIEF; item rusak dibuang, tanpa item valid = null. */
export function parseBrief(data: unknown): Brief | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.items)) return null;
  const items: BriefItem[] = [];
  for (const raw of d.items) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    if (typeof o.name !== "string" || !o.name.trim()) continue;
    items.push({
      name: o.name.trim(),
      quantity: isNum(o.quantity) ? o.quantity : 0,
      unit: typeof o.unit === "string" ? o.unit : "",
      instructions: typeof o.instructions === "string" ? o.instructions : "",
      dose: parseDose(o.dose),
      handling: (HANDLING.includes(o.handling as string) ? o.handling : "NONE") as Handling,
    });
  }
  if (!items.length) return null;
  const patient = parsePatient(d.patient);
  const scheduleUrl = typeof d.scheduleUrl === "string" && /^https?:\/\//.test(d.scheduleUrl) ? d.scheduleUrl : undefined;
  const placement = parsePlacement(d.placement);
  const missionId = typeof d.missionId === "string" && /^[0-9a-f-]{36}$/i.test(d.missionId) ? d.missionId : undefined;
  return { sequence: isNum(d.sequence) ? d.sequence : 1, ...(missionId ? { missionId } : {}), ...(isNum(d.rotateSequence) ? { rotateSequence: d.rotateSequence } : {}), items, ...(patient ? { patient } : {}), ...(scheduleUrl ? { scheduleUrl } : {}), ...(placement ? { placement } : {}) };
}

export const TRAY_COUNT = 2;
export const COMPARTMENTS_PER_TRAY = 6;

function parsePlacement(raw: unknown): BriefPlacement | null {
  if (!raw || typeof raw !== "object") return null;
  const { tray, compartment } = raw as Record<string, unknown>;
  const ok = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max;
  return ok(tray, TRAY_COUNT) && ok(compartment, COMPARTMENTS_PER_TRAY) ? { tray, compartment } : null;
}

/** "Tray 1 (atas) · Kompartemen 3" */
export function placementText(p: BriefPlacement): string {
  return `Tray ${p.tray} (${p.tray === 1 ? "atas" : "bawah"}) · Kompartemen ${p.compartment}`;
}
