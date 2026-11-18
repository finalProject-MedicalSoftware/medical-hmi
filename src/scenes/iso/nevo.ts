import { World } from "./world";

/**
 * Robot NEVO isometrik, mengikuti foto referensi (public/images/nevo): badan putih tinggi, panel depan abu gelap
 * dengan bar sensor, aksen merah di bahu, strip LED cyan, dasar gelap dengan bar LED, kepala putih berlayar hitam
 * dengan pita merah + cincin telinga cyan, dan di BELAKANG rak obat gelap (2 rak + bin bawah).
 * Depan = +x. Koordinat bahan di sini = satuan dunia ≈ px.
 */
export const SCREEN = { x: 29, y0: -36, y1: 36, zTop: 234, zBot: 188 };
export const SHELF1_Z = 123; // permukaan rak atas (kompartemen tugas)
export const SLOT = { x: -64, y: -12 };

export function addNevo(w: World, opts: { pillOnShelf?: { x: number; y: number; z: number } | null; ledPulse?: number } = {}) {
  const pulse = opts.ledPulse ?? 1;
  // dasar: gelap + bibir putih + bar LED depan
  w.box(-64, 64, -50, 50, 0, 26, "dark", { r: 14, steps: 5, halo: true });
  w.box(-66, 66, -52, 52, 26, 34, "white", { r: 15, steps: 5 });
  w.box(64, 66.5, -26, 26, 9, 19, "cyan", { r: 3, bevel: 0 });
  // badan putih + bahu
  w.box(-36, 34, -40, 40, 34, 160, "white", { r: 18, steps: 6, bevel: 1.2 });
  w.box(-38, 36, -42, 42, 156, 180, "white", { r: 18, steps: 6, bevel: 1.2 });
  // panel depan gelap + bar sensor + strip LED + aksen merah
  w.box(34, 36.6, -30, 30, 46, 152, "dark", { r: 10, bevel: 0.3 });
  w.box(36.6, 38.4, -13, 13, 138, 145, "dark", { r: 3, bevel: 0 });
  for (const sy of [-1, 1] as const) {
    w.box(34, 36.8, sy * 33 - 1, sy * 33 + 1, 58, 128, "cyan", { r: 1, bevel: 0, steps: 2 });
    w.box(34, 37, sy * 32 - 5, sy * 32 + 5, 150, 164, "red", { r: 2, bevel: 0.3 });
  }
  // punggung gelap (dinding belakang badan) tempat rak menempel
  w.box(-40, -35, -40, 40, 40, 172, "dark", { r: 6, bevel: 0.4 });
  // rak 1 (kompartemen tugas) & rak 2, bin bawah
  w.box(-96, -36, -38, 38, 118, SHELF1_Z, "dark", { r: 8, steps: 4 });
  w.box(-96, -36, -38, 38, 84, 89, "dark", { r: 8, steps: 4 });
  w.box(-100, -36, -42, 42, 40, 46, "dark", { r: 8, steps: 4 });
  w.box(-101, -95, -42, 42, 46, 68, "dark", { r: 5, bevel: 0.4 });
  w.box(-101, -36, -43, -37, 46, 68, "dark", { r: 5, bevel: 0.4 });
  w.box(-101, -36, 37, 43, 46, 68, "dark", { r: 5, bevel: 0.4 });
  // isi bin (botol oranye) + cangkir di rak 2
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) w.post(-88 + i * 16, -27 + j * 18, 5.4, 46, 62, "orange", { steps: 14 });
  w.post(-66, 10, 7, 89, 101, "white", { steps: 16 }); w.post(-66, 10, 7.4, 101, 104, "red", { steps: 16 });
  if (opts.pillOnShelf !== null) {
    const p = opts.pillOnShelf ?? { x: SLOT.x, y: SLOT.y, z: SHELF1_Z };
    w.post(p.x, p.y, 8, p.z, p.z + 11, "white", { steps: 18 });
    w.post(p.x, p.y, 8.4, p.z + 11, p.z + 14, "cyan", { steps: 18, bevel: 0 });
  }
  // leher + kepala + layar + pita merah + cincin telinga
  w.post(0, 0, 11, 180, 188, "dark", { steps: 16 });
  w.box(-26, 26, -44, 44, 184, 240, "white", { r: 14, steps: 6, bevel: 1.4 });
  w.box(26, 28.6, -37, 37, 188, 234, "dark", { r: 8, bevel: 0 });
  w.box(-22, 22, -45, 45, 240, 244.5, "red", { r: 3, bevel: 0.4 });
  for (const sy of [-1, 1] as const) {
    w.box(-5, 5, sy * 45 - 1.2, sy * 45 + 1.2, 206, 242, "red", { r: 2, bevel: 0 });
    w.box(-9, 9, sy * 45 + (sy > 0 ? 1.2 : -4.2), sy * 45 + (sy > 0 ? 4.2 : -1.2), 208 - pulse * 0, 224, "cyan", { r: 5, bevel: 0 });
  }
}
