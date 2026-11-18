/** Skrip frame untuk simulasi satu pengantaran (urutan sama seperti robot nyata). */
export interface DemoStep { atMs: number; frame: unknown; label: string }

export const DEMO_STEPS: DemoStep[] = [
  { atMs: 0, frame: { code: "ACK", data: { command_id: "OP", status: "ENQUEUED" } }, label: "Robot menerima tugas (ACK OP)" },
  { atMs: 3000, frame: { code: "POSITION", data: { x: 1.2, y: 0.4, yaw: 0, battery: 82 } }, label: "Berjalan menuju kamar" },
  { atMs: 9000, frame: { code: "GOAL_COMPLETE", data: { sequence: 1 } }, label: "Tiba di tujuan 1" },
  { atMs: 12000, frame: { code: "PHASE", data: { sequence: 1, phase: "PRESENTING" } }, label: "Menyampaikan aturan pakai" },
  { atMs: 24000, frame: { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } }, label: "Berputar (tray di belakang)" },
  { atMs: 32000, frame: { code: "PHASE", data: { sequence: 1, phase: "WAITING_PICKUP" } }, label: "Menunggu obat diambil" },
  { atMs: 42000, frame: { code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } }, label: "Kamera: obat sudah diambil" },
  { atMs: 48000, frame: { code: "POSITION", data: { x: 0.5, y: 0.2, yaw: 3.14, battery: 81 } }, label: "Kembali ke home base" },
  { atMs: 54000, frame: { code: "PHASE", data: { phase: "IDLE" } }, label: "Sampai home base, siap lagi" },
];
