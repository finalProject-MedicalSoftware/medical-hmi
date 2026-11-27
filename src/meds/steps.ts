import type { BriefItem, Handling, MealTiming, Route } from "./types";

/**
 * Satu obat -> urutan langkah animasi (data murni). Teks pendek besar, tanpa kalimat panjang.
 * Resep lama (tanpa dose): satu langkah teks dari `instructions`.
 */

export type StepKind = "what" | "route" | "times" | "meal" | "duration" | "special" | "note" | "text";

export interface Step {
  kind: StepKind;
  caption: string;
  /** Kalimat yang diucapkan robot untuk langkah ini (selaras dengan caption dan teks SIMRS `instructions`). */
  say: string;
  ms: number; // lama tampil (minimum; garis waktu menambah bila ucapan lebih panjang)
  drug?: string; amount?: number; unit?: string; times?: number; meal?: MealTiming; days?: number; route?: Route; handling?: Handling;
}

const FRACTIONS: Record<number, string> = { 0.25: "1/4", 0.5: "1/2", 0.75: "3/4" };

export function formatAmount(n: number): string {
  const whole = Math.trunc(n);
  const rest = Math.round((n - whole) * 100) / 100;
  if (rest === 0) return String(whole);
  const frac = FRACTIONS[rest];
  if (frac) return whole > 0 ? `${whole} ${frac}` : frac;
  return String(n).replace(".", ",");
}

const ROUTE_VERB: Record<Route, string> = {
  ORAL: "Minum", CHEW: "Kunyah", DISSOLVE: "Larutkan", DROPS: "Teteskan", TOPICAL: "Oleskan", INHALE: "Hirup", INJECTION: "Disuntik perawat",
};
export const MEAL_CAPTION: Record<MealTiming, string> = {
  ANYTIME: "Kapan saja", BEFORE_MEAL: "Sebelum makan", AFTER_MEAL: "Sesudah makan", WITH_MEAL: "Bersama makan",
};
export const HANDLING_CAPTION: Record<Handling, string> = {
  NONE: "", COLD_CHAIN: "Obat dingin: simpan di tempat sejuk", CONTROLLED: "Obat khusus: ikuti arahan perawat", HIGH_ALERT: "Obat perlu kewaspadaan: patuhi dosis",
};

const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/** Teks bebas (resep tanpa dosis terstruktur, catatan dokter) tidak bisa direkam: robot meminta membaca layar. */
export const READ_SCREEN_SAY = "Mohon baca petunjuk di layar.";

export function buildSteps(item: BriefItem): Step[] {
  const d = item.dose;
  const special: Step[] = item.handling !== "NONE"
    ? [{ kind: "special", caption: HANDLING_CAPTION[item.handling], say: sentence(HANDLING_CAPTION[item.handling]), ms: 5500, handling: item.handling }] : [];
  if (!d) {
    const text = item.instructions || item.name;
    return [{ kind: "text", caption: text, say: READ_SCREEN_SAY, ms: 8000 }, ...special];
  }
  const what = d.route === "INJECTION" ? ROUTE_VERB.INJECTION : `${ROUTE_VERB[d.route]} ${formatAmount(d.amount)} ${d.unit}`;
  const steps: Step[] = [
    { kind: "what", caption: what, say: d.route === "INJECTION" ? "Obat ini disuntikkan oleh perawat." : sentence(what), ms: 6500, drug: item.name, amount: d.amount, unit: d.unit, route: d.route },
  ];
  // Suntik: perawat yang memberi, tetapi jadwalnya (berapa kali, sebelum/sesudah makan, berapa hari) tetap
  // ditampilkan karena tertulis di resep SIMRS (mis. insulin 3 kali sehari sebelum makan).
  {
    steps.push({ kind: "times", caption: `${d.timesPerDay} kali sehari`, say: sentence(`${d.timesPerDay} kali sehari`), ms: 5000, times: d.timesPerDay });
    if (d.mealTiming !== "ANYTIME") steps.push({ kind: "meal", caption: MEAL_CAPTION[d.mealTiming], say: sentence(MEAL_CAPTION[d.mealTiming]), ms: 5000, meal: d.mealTiming });
    if (d.durationDays) steps.push({ kind: "duration", caption: `Selama ${d.durationDays} hari`, say: sentence(`Selama ${d.durationDays} hari`), ms: 5000, days: d.durationDays });
    if (d.note) steps.push({ kind: "note", caption: d.note, say: READ_SCREEN_SAY, ms: 6500 });
  }
  return [...steps, ...special];
}

export const totalMs = (steps: Step[]) => steps.reduce((a, s) => a + s.ms, 0);
