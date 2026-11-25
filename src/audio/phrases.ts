import { buildSteps } from "../meds/steps";
import type { BriefItem, MealTiming, Route } from "../meds/types";
import { CATALOG } from "../sim/catalog";

/**
 * Pustaka klip suara: kalimat TETAP yang bisa direkam sekali (ElevenLabs / Azure / Google) lalu diputar offline.
 * Ucapan robot dipecah per kalimat; kalimat yang punya klip diputar dari `public/voice/<id>.mp3`, sisanya (mis. nama obat
 * baru dari SIMRS) tetap diucapkan TTS perangkat. Jadi data SIMRS apa pun selalu terucap, klip hanya memperhalus suara.
 */

/** Kalimat status di luar presentasi obat (dipakai Stage). */
export const SAY = {
  greet: "Obat Anda sudah tiba. Mohon perhatikan cara memakainya.",
  done: "Sudah jelas? Terima kasih. Robot akan berputar. Mohon beri ruang.",
  calling: "Menghubungkan dengan dokter.",
  rotating: "Robot akan berputar. Mohon beri ruang.",
  pickup: "Silakan ambil obat Anda di belakang robot.",
  pickupReminder: "Mohon ambil obat Anda.",
  thanks: "Terima kasih. Cepat sembuh.",
  notCollected: "Obat belum diambil. Perawat akan membantu Anda.",
  ask: "Sebelum mulai, ada yang ingin ditanyakan ke dokter? Lambaikan tangan untuk memanggil dokter.",
  identify: "Mohon tunjukkan gelang Anda ke kamera robot.",
  identifyRetry: "Gelang belum cocok. Mohon tunjukkan gelang Anda sekali lagi.",
  identifyWrong: "Maaf, gelang ini bukan untuk obat ini. Perawat akan membantu.",
  identified: "Terima kasih, gelang sudah cocok.",
  summary: "Ini jadwal obat Anda. Keluarga bisa memindai kode QR untuk menyimpannya.",
  summaryNoQr: "Ini jadwal obat Anda. Mohon diingat, ya.",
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

const ROUTES: Route[] = ["ORAL", "CHEW", "DISSOLVE", "DROPS", "TOPICAL", "INHALE", "INJECTION"];
const MEALS: MealTiming[] = ["BEFORE_MEAL", "AFTER_MEAL", "WITH_MEAL", "ANYTIME"];
const AMOUNTS = [0.25, 0.5, 1, 1.5, 2, 3];
const UNITS = ["tablet", "kapsul", "tetes", "ml", "sendok", "puff", "oles", "botol", "vial", "ampul"];

/** Semua kalimat tetap yang layak direkam: status, sapaan, "Obat X dari Y", dosis umum, frekuensi, makan, lama, obat khusus, nama obat katalog SIMRS. */
export function allPhrases(core = false): string[] {
  const out = new Set<string>(Object.values(SAY).flatMap(splitSentences));
  for (let n = 1; n <= (core ? 3 : 6); n++) for (let i = 1; i <= n; i++) out.add(`Obat ${i} dari ${n}.`);
  const mk = (route: Route, amount: number, unit: string, extra: Partial<BriefItem["dose"] & object> = {}): BriefItem => ({
    name: "x", quantity: 1, unit, instructions: "", handling: "NONE",
    dose: { amount, unit, timesPerDay: 1, mealTiming: "ANYTIME", durationDays: null, route, note: null, ...extra },
  });
  const add = (it: BriefItem) => buildSteps(it).forEach((s) => splitSentences(s.say).forEach((x) => out.add(x)));
  // kalimat tetap peringatan alergi (kuis/cek pemahaman dihapus 2026-11-23: interaksi sentuh dikurangi)
  ["Perhatian.", "Bila ragu dengan obat ini, panggil perawat."].forEach((x) => out.add(x));
  if (core) {
    // inti untuk rekaman manual: obat katalog SIMRS dengan dosis default + variasi umum frekuensi/makan/lama
    for (const c of CATALOG) {
      out.add(`${c.name}.`);
      add({ ...mk(c.route, c.amount, c.doseUnit, { timesPerDay: c.timesPerDay, mealTiming: c.mealTiming, durationDays: c.durationDays }), handling: c.handling });
    }
    for (let t = 1; t <= 4; t++) add(mk("ORAL", 1, "tablet", { timesPerDay: t }));
    for (const m of MEALS) add(mk("ORAL", 1, "tablet", { mealTiming: m }));
    for (const d of [3, 5, 7, 10, 14]) add(mk("ORAL", 1, "tablet", { durationDays: d }));
    for (const a of [0.5, 2]) for (const u of ["tablet", "kapsul"]) add(mk("ORAL", a, u));
    return [...out];
  }
  for (const r of ROUTES) for (const a of AMOUNTS) for (const u of UNITS) buildSteps(mk(r, a, u)).forEach((s) => splitSentences(s.say).forEach((x) => out.add(x)));
  for (let t = 1; t <= 6; t++) for (const m of MEALS) buildSteps(mk("ORAL", 1, "tablet", { timesPerDay: t, mealTiming: m })).forEach((s) => splitSentences(s.say).forEach((x) => out.add(x)));
  for (let d = 1; d <= 90; d++) buildSteps(mk("ORAL", 1, "tablet", { durationDays: d })).forEach((s) => splitSentences(s.say).forEach((x) => out.add(x)));
  for (const h of ["COLD_CHAIN", "CONTROLLED", "HIGH_ALERT"] as const) buildSteps({ ...mk("ORAL", 1, "tablet"), handling: h }).forEach((s) => splitSentences(s.say).forEach((x) => out.add(x)));
  for (const c of CATALOG) out.add(`${c.name}.`);
  return [...out];
}
