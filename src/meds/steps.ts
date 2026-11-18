import type { BriefItem, Handling, MealTiming, Route } from "./types";

/**
 * Satu obat -> urutan langkah animasi (data murni). Teks pendek besar, tanpa kalimat panjang.
 * Resep lama (tanpa dose): satu langkah teks dari `instructions`.
 */

export type StepKind = "what" | "route" | "times" | "meal" | "duration" | "special" | "note" | "text";

export interface Step {
  kind: StepKind;
  caption: string;
  ms: number; // lama tampil
  amount?: number; unit?: string; times?: number; meal?: MealTiming; days?: number; route?: Route; handling?: Handling;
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

export function buildSteps(item: BriefItem): Step[] {
  const d = item.dose;
  const special: Step[] = item.handling !== "NONE"
    ? [{ kind: "special", caption: HANDLING_CAPTION[item.handling], ms: 3500, handling: item.handling }] : [];
  if (!d) {
    return [{ kind: "text", caption: item.instructions || item.name, ms: 6000 }, ...special];
  }
  const steps: Step[] = [
    { kind: "what", caption: d.route === "INJECTION" ? ROUTE_VERB.INJECTION : `${ROUTE_VERB[d.route]} ${formatAmount(d.amount)} ${d.unit}`, ms: 4200, amount: d.amount, unit: d.unit, route: d.route },
  ];
  if (d.route !== "INJECTION") {
    steps.push({ kind: "times", caption: `${d.timesPerDay} kali sehari`, ms: 3500, times: d.timesPerDay });
    if (d.mealTiming !== "ANYTIME") steps.push({ kind: "meal", caption: MEAL_CAPTION[d.mealTiming], ms: 3500, meal: d.mealTiming });
    if (d.durationDays) steps.push({ kind: "duration", caption: `Selama ${d.durationDays} hari`, ms: 3000, days: d.durationDays });
    if (d.note) steps.push({ kind: "note", caption: d.note, ms: 4000 });
  }
  return [...steps, ...special];
}

export const totalMs = (steps: Step[]) => steps.reduce((a, s) => a + s.ms, 0);
