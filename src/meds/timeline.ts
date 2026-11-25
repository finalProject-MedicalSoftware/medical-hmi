import { estimateSpeechMs } from "../audio/speech";
import { SAY } from "../audio/phrases";
import { buildSteps, type Step } from "./steps";
import type { Brief } from "./types";

/** Garis waktu presentasi di depan pasien: sapaan -> tiap obat (tiap langkah) -> selesai. Murni, mudah diuji. */
export type Entry =
  | { kind: "greet"; ms: number; say: string }
  /** Jeda tanya setelah tiba: robot diam menunggu lambaian (panggil dokter); tanpa respons → lanjut. */
  | { kind: "ask"; ms: number; say: string }
  | { kind: "step"; ms: number; say: string; itemIndex: number; itemCount: number; itemName: string; step: Step; stepIndex: number; stepCount: number }
  /** Scan gelang: presentasi DITAHAN di sini sampai gelang cocok (atau perawat melewati lewat mode perawat). */
  | { kind: "identify"; ms: number; say: string }
  /** Kartu peringatan alergi dari SIMRS, sebelum obat dijelaskan. */
  | { kind: "allergy"; ms: number; say: string; allergies: string[] }
  /** Ringkasan jadwal semua obat + QR jadwal untuk keluarga (bila SIMRS memberi scheduleUrl). */
  | { kind: "summary"; ms: number; say: string }
  | { kind: "done"; ms: number; say: string };

export const GREET_MS = 5000;
/** Minimum langkah penutup (tanpa suara: cukup untuk membaca). Dengan suara, layar menunggu ucapan selesai. */
export const DONE_MS = 3000;
export const GREET_SAY = SAY.greet;
export const DONE_SAY = SAY.done;
/** Lama menunggu respons pasien SETELAH pertanyaan selesai diucapkan. */
export const ASK_WAIT_MS = 5000;
/** Ringkasan jadwal cukup lama agar keluarga sempat memindai QR. */
export const SUMMARY_MS = 15_000;
/** Jeda napas setelah kalimat selesai sebelum langkah berikutnya. */
// Tempo santai untuk pasien (lansia, sakit): jeda lebih panjang, perkiraan ucapan pada kecepatan pelan.
const GAP_MS = 1200;
const fit = (minMs: number, say: string) => Math.max(minMs, estimateSpeechMs(say, 0.8) + GAP_MS);

export function buildTimeline(brief: Brief | null): Entry[] {
  const out: Entry[] = [{ kind: "greet", ms: fit(GREET_MS, GREET_SAY), say: GREET_SAY }];
  if (brief?.patient) {
    out.push({ kind: "identify", ms: fit(4000, SAY.identify), say: SAY.identify });
    const al = brief.patient.allergies;
    if (al.length) {
      const say = `Perhatian. Catatan alergi Anda: ${al.join(", ")}. Bila ragu dengan obat ini, panggil perawat.`;
      out.push({ kind: "allergy", ms: fit(6000, say), say, allergies: al });
    }
  }
  out.push({ kind: "ask", ms: estimateSpeechMs(SAY.ask, 0.8) + ASK_WAIT_MS, say: SAY.ask });
  if (brief) {
    brief.items.forEach((item, itemIndex) => {
      const steps = buildSteps(item);
      steps.forEach((step, stepIndex) => {
        // kalimat terpisah ("Obat 1 dari 2." / nama obat / langkah) agar tiap bagian bisa memakai klip suara sendiri
        const name = /[.!?]$/.test(item.name) ? item.name : `${item.name}.`;
        const say = `${stepIndex === 0 ? `Obat ${itemIndex + 1} dari ${brief.items.length}. ${name} ` : ""}${step.say}`;
        out.push({ kind: "step", ms: fit(step.ms, say), say, itemIndex, itemCount: brief.items.length, itemName: item.name, step, stepIndex, stepCount: steps.length });
      });
    });
  }
  if (brief) {
    // tanpa kuis/tanya-jawab sentuh (interaksi sentuh dikurangi, 2026-11-23): langsung ringkasan jadwal
    const say = brief.scheduleUrl ? SAY.summary : SAY.summaryNoQr;
    out.push({ kind: "summary", ms: Math.max(SUMMARY_MS, estimateSpeechMs(say, 0.8) + GAP_MS), say });
  }
  out.push({ kind: "done", ms: DONE_MS, say: DONE_SAY });
  return out;
}

export const timelineMs = (t: Entry[]) => t.reduce((a, e) => a + e.ms, 0);
