/** Skrip frame simulasi satu pengantaran sampai robot tiba; sisanya reaktif terhadap HMI (lihat Simulator). */
export interface DemoStep { atMs: number; frame: unknown; label: string }

/** Contoh BRIEF = items[] kontrak SIMRS (dua obat berdosis terstruktur + satu resep lama). */
export const SAMPLE_BRIEF = {
  sequence: 1,
  items: [
    { name: "Paracetamol 500 mg", quantity: 10, unit: "tablet", instructions: "Minum 1/2 tablet, 3 kali sehari, sesudah makan, selama 5 hari.", handling: "NONE",
      dose: { amount: 0.5, unit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 5, route: "ORAL", note: "bila demam" } },
    { name: "Tetes mata", quantity: 1, unit: "botol", instructions: "Teteskan 2 tetes, 4 kali sehari.", handling: "COLD_CHAIN",
      dose: { amount: 2, unit: "tetes", timesPerDay: 4, mealTiming: "ANYTIME", durationDays: 7, route: "DROPS", note: null } },
    { name: "Salep kulit", quantity: 1, unit: "tube", instructions: "Oleskan tipis pada area yang sakit, 2 kali sehari.", handling: "NONE", dose: null },
  ],
};

export const DEMO_STEPS: DemoStep[] = [
  { atMs: 0, frame: { code: "ACK", data: { command_id: "OP", status: "ENQUEUED" } }, label: "Robot menerima tugas (ACK OP)" },
  { atMs: 3000, frame: { code: "POSITION", data: { x: 1.2, y: 0.4, yaw: 0, battery: 82 } }, label: "Berjalan menuju kamar" },
  { atMs: 8000, frame: { code: "BRIEF", data: SAMPLE_BRIEF }, label: "Ringkasan obat tujuan 1 (BRIEF)" },
  { atMs: 8500, frame: { code: "GOAL_COMPLETE", data: { sequence: 1 } }, label: "Tiba di tujuan 1" },
];
