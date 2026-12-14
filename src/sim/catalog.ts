import type { MealTiming, Route } from "../meds/types";

/**
 * Katalog obat sementara = tabel `Medicine` seed SIMRS Dummy (simrs-dummy/medical-simrs-web/prisma/seed.ts).
 * Dipakai simulator untuk membuat BRIEF sesuai obat yang DIPILIH (animasi mengikuti data ini).
 */
export interface CatalogItem {
  code: string; name: string; unit: string; category: string; handling: "NONE" | "COLD_CHAIN" | "CONTROLLED" | "HIGH_ALERT";
  route: Route; amount: number; doseUnit: string; timesPerDay: number; mealTiming: MealTiming; durationDays: number | null; quantity: number;
}

export const CATALOG: CatalogItem[] = [
  { code: "MED-PCM-500", name: "Paracetamol 500mg Tablet", unit: "tablet", category: "Analgesik / Antipiretik", handling: "NONE", route: "ORAL", amount: 1, doseUnit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 5, quantity: 15 },
  { code: "MED-AMX-500", name: "Amoxicillin 500mg Kapsul", unit: "kapsul", category: "Antibiotik", handling: "NONE", route: "ORAL", amount: 1, doseUnit: "kapsul", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 7, quantity: 21 },
  { code: "MED-CTM-004", name: "Chlorpheniramine 4mg Tablet", unit: "tablet", category: "Antihistamin", handling: "NONE", route: "ORAL", amount: 1, doseUnit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 3, quantity: 9 },
  { code: "MED-OMP-020", name: "Omeprazole 20mg Kapsul", unit: "kapsul", category: "Antasida & PPI", handling: "NONE", route: "ORAL", amount: 1, doseUnit: "kapsul", timesPerDay: 1, mealTiming: "BEFORE_MEAL", durationDays: 14, quantity: 14 },
  { code: "MED-IV-NS500", name: "Cairan Infus Normal Saline 0.9% 500ml", unit: "botol", category: "Cairan Intravena", handling: "NONE", route: "INJECTION", amount: 1, doseUnit: "botol", timesPerDay: 1, mealTiming: "ANYTIME", durationDays: null, quantity: 1 },
  { code: "MED-INS-100", name: "Insulin Rapid-Acting 100 IU/ml Vial", unit: "vial", category: "Antidiabetik", handling: "COLD_CHAIN", route: "INJECTION", amount: 1, doseUnit: "vial", timesPerDay: 3, mealTiming: "BEFORE_MEAL", durationDays: null, quantity: 1 },
  { code: "MED-MOR-010", name: "Morfin 10mg/ml Ampul", unit: "ampul", category: "Analgesik Opioid", handling: "CONTROLLED", route: "INJECTION", amount: 1, doseUnit: "ampul", timesPerDay: 1, mealTiming: "ANYTIME", durationDays: null, quantity: 2 },
];

export interface Pick { code: string; amount: number; timesPerDay: number; mealTiming: MealTiming; durationDays: number | null }

export function defaultPick(c: CatalogItem): Pick {
  return { code: c.code, amount: c.amount, timesPerDay: c.timesPerDay, mealTiming: c.mealTiming, durationDays: c.durationDays };
}

const MEAL_TEXT: Record<MealTiming, string> = { ANYTIME: "kapan saja", BEFORE_MEAL: "sebelum makan", AFTER_MEAL: "sesudah makan", WITH_MEAL: "bersama makan" };

/** Isi BRIEF (items[] kontrak SIMRS) dari obat terpilih. */
export function buildBrief(picks: Pick[], sequence = 1) {
  const items = picks.flatMap((p) => {
    const c = CATALOG.find((x) => x.code === p.code);
    if (!c) return [];
    const inj = c.route === "INJECTION";
    return [{
      name: c.name, quantity: c.quantity, unit: c.unit, handling: c.handling,
      instructions: inj ? "Diberikan oleh perawat." : `Minum ${p.amount} ${c.doseUnit}, ${p.timesPerDay} kali sehari, ${MEAL_TEXT[p.mealTiming]}${p.durationDays ? `, selama ${p.durationDays} hari` : ""}.`,
      dose: { amount: p.amount, unit: c.doseUnit, timesPerDay: p.timesPerDay, mealTiming: p.mealTiming, durationDays: p.durationDays, route: c.route, note: null },
    }];
  });
  // Contoh letak: tujuan ke-n di kompartemen ke-n (tray 1 atas dulu), sama seperti nomor 0–11 di dashboard.
  const n = Math.max(0, sequence - 1) % 12;
  return { sequence, items, placement: { tray: Math.floor(n / 6) + 1, compartment: (n % 6) + 1 } };
}
