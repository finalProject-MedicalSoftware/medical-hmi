/**
 * Skrip demo dari awal: robot menyala (INIT persis format nevo_diagnostic_node + READY nevo_robot_api,
 * masa tenggang dipercepat), menerima tugas, berjalan, tiba. Sisanya reaktif terhadap HMI (lihat Simulator):
 * scan gelang otomatis saat layar meminta, PRESENT_DONE → berputar → diambil → pulang.
 */
export interface DemoStep { atMs: number; frame: unknown; label: string; code?: string }

/** Contoh BRIEF = items[] kontrak SIMRS (dua obat berdosis terstruktur + satu resep lama). */
/** MRN gelang contoh (cetak dari SIMRS pasien SYN-MRN-001, atau ketik di simulator: "Scan gelang"). */
export const SAMPLE_MRN = "SYN-MRN-001";
export const SAMPLE_BRIEF = {
  sequence: 1,
  // identitas dari SIMRS `hmi.patient` (hash MRN, inisial, alergi) + URL jadwal keluarga
  patient: { mrnHash: "eaff2c606ee1e36d086e312d2281d7837ef53617992fc8b5c48fba532dda4721", initials: "B.S.", allergies: ["Ibuprofen"] },
  scheduleUrl: "http://localhost:3000/jadwal/DELIV-DEMO?t=0.demo",
  items: [
    { name: "Paracetamol 500 mg", quantity: 10, unit: "tablet", instructions: "Minum 1/2 tablet, 3 kali sehari, sesudah makan, selama 5 hari.", handling: "NONE",
      dose: { amount: 0.5, unit: "tablet", timesPerDay: 3, mealTiming: "AFTER_MEAL", durationDays: 5, route: "ORAL", note: "bila demam" } },
    { name: "Tetes mata", quantity: 1, unit: "botol", instructions: "Teteskan 2 tetes, 4 kali sehari.", handling: "COLD_CHAIN",
      dose: { amount: 2, unit: "tetes", timesPerDay: 4, mealTiming: "ANYTIME", durationDays: 7, route: "DROPS", note: null } },
    { name: "Salep kulit", quantity: 1, unit: "tube", instructions: "Oleskan tipis pada area yang sakit, 2 kali sehari.", handling: "NONE", dose: null },
  ],
};

const ROBOT = { robot_id: "TFRB2", ui_id: "TFUI2" };
const init = (status: string, init_message: string) => ({ code: "INIT", data: { ...ROBOT, status, init_message } });
/** Lama layar persiapan di demo (robot nyata: masa tenggang 30 dtk + pemeriksaan). */
export const BOOT_MS = 11000;
const GRACE_MS = 5000;

export const DEMO_STEPS: DemoStep[] = [
  { atMs: 0, frame: init("INITIALIZING", "System boot started. Waiting for grace period."), label: "INIT boot (masa tenggang)" },
  { atMs: GRACE_MS, frame: init("INITIALIZING", "Grace period elapsed. Checking system readiness."), label: "INIT mulai memeriksa" },
  ...[6, 7, 8, 9, 10].map((sec) => ({ atMs: sec * 1000, frame: init("INITIALIZING", `Checking system topics… elapsed ${sec} s.`), label: `INIT memeriksa (${sec} dtk)` })),
  { atMs: BOOT_MS, frame: init("READY", "All systems operational. Robot is ready."), label: "INIT READY" },
  { atMs: BOOT_MS + 200, frame: { code: "READY", data: { ...ROBOT, mode: "navigation", ready: true } }, label: "READY (robot_api, mode navigasi)" },
  { atMs: BOOT_MS + 4000, frame: { code: "ACK", data: { command_id: "OP", status: "ENQUEUED" } }, label: "Robot menerima tugas (ACK OP)" },
  { atMs: BOOT_MS + 7000, frame: { code: "POSITION", data: { x: 1.2, y: 0.4, yaw: 0, battery: 82 } }, label: "Berjalan menuju kamar" },
  { atMs: BOOT_MS + 12000, frame: { code: "BRIEF", data: SAMPLE_BRIEF }, label: "Ringkasan obat tujuan 1 (BRIEF)", code: "BRIEF" },
  { atMs: BOOT_MS + 12500, frame: { code: "GOAL_COMPLETE", data: { sequence: 1 } }, label: "Tiba di tujuan 1" },
];
