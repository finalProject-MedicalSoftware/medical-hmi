import type { Brief } from "./types";
import { MEAL_CAPTION } from "./steps";

/**
 * Cek pemahaman (teach-back) SEKALI di akhir penjelasan: satu pertanyaan dari obat pertama yang berdosis.
 * Murni & deterministik (pilihan diacak dengan seed dari nama obat agar uji stabil).
 */
export interface Quiz { question: string; say: string; options: string[]; answer: number; itemName: string }

export function buildQuiz(brief: Brief | null): Quiz | null {
  const item = brief?.items.find((i) => i.dose && i.dose.route !== "INJECTION");
  if (!item || !item.dose) return null;
  const d = item.dose;
  const name = item.name;
  let correct: string, wrong: string[], question: string;
  if (d.mealTiming !== "ANYTIME" && d.timesPerDay > 0 && hashOf(name) % 2 === 1) {
    question = `${name} diminum kapan?`;
    correct = MEAL_CAPTION[d.mealTiming];
    wrong = (["BEFORE_MEAL", "AFTER_MEAL", "WITH_MEAL"] as const).filter((m) => m !== d.mealTiming).map((m) => MEAL_CAPTION[m]);
  } else {
    question = `Berapa kali sehari ${name} dipakai?`;
    correct = `${d.timesPerDay} kali`;
    const pool = [1, 2, 3, 4].filter((n) => n !== d.timesPerDay);
    wrong = pool.slice(0, 2).map((n) => `${n} kali`);
  }
  const options = [correct, ...wrong.slice(0, 2)];
  // urutan pilihan: geser sesuai hash agar jawaban benar tidak selalu di posisi pertama
  const shift = hashOf(name) % options.length;
  const rotated = options.map((_, i) => options[(i + shift) % options.length]);
  return { question, say: `Satu pertanyaan singkat. ${question} Sentuh jawaban di layar.`, options: rotated, answer: rotated.indexOf(correct), itemName: name };
}

function hashOf(s: string) {
  let h = 7;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}
