import { buildSteps, READ_SCREEN_SAY } from "../meds/steps";
import type { BriefItem, MealTiming, Route } from "../meds/types";
import { CATALOG } from "../sim/catalog";

/**
 * Pustaka klip suara: kalimat TETAP yang direkam sekali dengan satu suara ElevenLabs lalu diputar offline.
 * Ucapan robot dipecah per kalimat; kalimat yang punya klip diputar dari `public/voice/<id>.m4a`, sisanya (mis. nama obat
 * baru dari SIMRS) TIDAK diucapkan, hanya tampil di layar, agar suara robot selalu sama.
 */

/** Kalimat status di luar presentasi obat (dipakai Stage). */
export const SAY = {
  greet: "Obat Anda sudah tiba. Mohon perhatikan cara memakainya.",
  // "Robot akan berputar. Mohon beri ruang." hanya diucapkan saat state ROTATING (tidak diulang di penutup)
  done: "Sudah jelas? Terima kasih.",
  calling: "Menghubungkan dengan perawat.",
  rotating: "Robot akan berputar. Mohon beri ruang.",
  pickup: "Silakan ambil obat Anda di belakang robot.",
  pickupReminder: "Mohon ambil obat Anda.",
  thanks: "Terima kasih. Cepat sembuh.",
  notCollected: "Obat belum diambil. Perawat akan membantu Anda.",
  ask: "Sebelum mulai, ada yang ingin ditanyakan ke perawat? Lambaikan tangan untuk memanggil perawat.",
  identify: "Mohon tunjukkan gelang Anda ke kamera robot.",
  identifyRetry: "Gelang belum cocok. Mohon tunjukkan gelang Anda sekali lagi.",
  identifyWrong: "Maaf, gelang ini bukan untuk obat ini. Perawat akan membantu.",
  identified: "Terima kasih, gelang sudah cocok.",
  summary: "Ini jadwal obat Anda. Keluarga bisa memindai kode QR untuk menyimpannya.",
  summaryNoQr: "Ini jadwal obat Anda. Mohon diingat, ya.",
  // nama alergi hanya di layar (tidak bisa direkam untuk semua kemungkinan)
  allergy: "Perhatian. Anda punya catatan alergi, lihat di layar. Bila ragu dengan obat ini, panggil perawat.",
  // pasien memanggil perawat (lambaian atau tombol): memakai klip yang sudah ada
  nurseAsked: "Perawat akan membantu Anda.",
  // henti darurat (kontrak hmi.md §10.4)
  estop: "Robot berhenti darurat. Perawat akan membantu.",
} as const;

/** Kunci pencocokan klip: huruf kecil, spasi tunggal, tanpa tanda baca di ujung. */
export function phraseKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?:]+$/, "").trim();
}

/** Pecah ucapan jadi kalimat (titik/tanya/seru diikuti spasi). "0.9%" tidak terpecah karena tanpa spasi. */
export function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
}

/** Nama berkas klip yang stabil dan aman (dipakai skrip pembuat & manifest). */
export function clipId(text: string): string {
  const k = phraseKey(text).normalize("NFKD").replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").slice(0, 60);
  let h = 5381;
  for (const ch of phraseKey(text)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return `${k}-${h.toString(36)}`;
}

const MEALS: MealTiming[] = ["BEFORE_MEAL", "AFTER_MEAL", "WITH_MEAL", "ANYTIME"];
/** Kombinasi dosis yang masuk akal per rute (bukan semua kemungkinan): kalimat di luar ini tidak diucapkan, cukup tampil di layar. */
const DOSES: [Route, string, number[]][] = [
  ["ORAL", "tablet", [0.5, 1, 1.5, 2, 3, 4]], ["ORAL", "kapsul", [0.5, 1, 1.5, 2, 3, 4]],
  ["ORAL", "sendok", [0.5, 1, 2]], ["ORAL", "ml", [2.5, 5, 10, 15]],
  ["CHEW", "tablet", [0.5, 1, 2]], ["DISSOLVE", "tablet", [0.5, 1, 2]],
  ["DROPS", "tetes", [1, 2, 3]], ["TOPICAL", "oles", [1]], ["INHALE", "puff", [1, 2]], ["INJECTION", "vial", [1]],
];
const DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 21, 30];

/**
 * Semua kalimat yang direkam (satu suara ElevenLabs). Pemutar HANYA memakai klip: kalimat di luar daftar ini
 * (mis. nama obat baru dari SIMRS) tidak diucapkan agar suara tidak pernah berganti ke TTS perangkat.
 */
export function allPhrases(): string[] {
  const out = new Set<string>(Object.values(SAY).flatMap(splitSentences));
  for (let n = 1; n <= 6; n++) for (let i = 1; i <= n; i++) out.add(`Obat ${i} dari ${n}.`);
  const mk = (route: Route, amount: number, unit: string, extra: Partial<BriefItem["dose"] & object> = {}): BriefItem => ({
    name: "x", quantity: 1, unit, instructions: "", handling: "NONE",
    dose: { amount, unit, timesPerDay: 1, mealTiming: "ANYTIME", durationDays: null, route, note: null, ...extra },
  });
  const add = (it: BriefItem) => buildSteps(it).forEach((s) => splitSentences(s.say).forEach((x) => out.add(x)));
  out.add(READ_SCREEN_SAY);
  for (const c of CATALOG) {
    out.add(/[.!?]$/.test(c.name) ? c.name : `${c.name}.`);
    add({ ...mk(c.route, c.amount, c.doseUnit, { timesPerDay: c.timesPerDay, mealTiming: c.mealTiming, durationDays: c.durationDays }), handling: c.handling });
  }
  for (const [r, u, as] of DOSES) for (const a of as) add(mk(r, a, u));
  for (let t = 1; t <= 6; t++) add(mk("ORAL", 1, "tablet", { timesPerDay: t }));
  for (const m of MEALS) add(mk("ORAL", 1, "tablet", { mealTiming: m }));
  for (const d of DAYS) add(mk("ORAL", 1, "tablet", { durationDays: d }));
  for (const h of ["COLD_CHAIN", "CONTROLLED", "HIGH_ALERT"] as const) add({ ...mk("ORAL", 1, "tablet"), handling: h });
  return [...out];
}
