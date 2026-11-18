import {
  cylinder, depthOf, lineSvg, radialTicks, ring, slabOf, solidSvg, type Point3, type Projection, type SolidStyle,
} from "./iso-kit";

/**
 * Robot NEVO isometrik (dibangun dari prisma, digambar ulang tiap frame pada azimuth kamera baru:
 * putar robot 180° = kamera mengorbit 180°). Depan robot = +x (layar kepala), tempat obat di BELAKANG (−x).
 * Satuan dunia ≈ 1 px; z ke atas.
 */

export const ELEVATION = 28;
const ORIGIN: [number, number] = [200, 236];

export interface RobotPose {
  az: number; // azimuth kamera (derajat)
  /** Tangan pengambil obat: posisi x (−x = menjauh dari robot) dan tinggi z; null = tanpa tangan. */
  hand?: { x: number; z: number } | null;
  /** Obat di tray (x,y,z); null = tidak ada. */
  pill?: { x: number; y: number; z: number } | null;
}

interface Part { c: Point3; svg: string }

export function buildRobotSvg({ az, hand = null, pill = { x: -62, y: -14, z: 36 } }: RobotPose): string {
  const P: Projection = { origin: ORIGIN, scale: 1, azimuth: az, elevation: ELEVATION };
  const parts: Part[] = [];
  const add = (c: Point3, paths: ReturnType<typeof slabOf>, style: SolidStyle) => parts.push({ c, svg: solidSvg(paths, style) });
  const slab = (x: number, y: number, w: number, d: number, r: number, z: number, h: number, style: SolidStyle, steps = 4, bevel = 0.8) =>
    add([x + w / 2, y + d / 2, z + h / 2], slabOf({ x, y, w, d, r }, z, h, P, steps, bevel), style);
  const post = (cx: number, cy: number, r: number, z: number, h: number, style: SolidStyle, steps = 20) =>
    add([cx, cy, z + h / 2], cylinder(cx, cy, r, z, h, P, steps, 0.6), style);

  // lantai: piringan putar + skala derajat
  const floor = [
    solidSvg(cylinder(0, 0, 142, -2, 4, P, 64, 0.6), { tone: "lo", halo: true }),
    lineSvg(ring(0, 0, 132, 2, P, 64), { tone: "faint" }),
  ];
  const ticks = radialTicks(0, 0, 138, 72, 6, 2, [3, 7], P);
  floor.push(lineSvg(ticks.minor, { tone: "faint" }), lineSvg(ticks.major, { tone: "mid" }));

  // sasis, roda, badan
  slab(-50, -46, 100, 92, 16, 2, 16, { tone: "lo" }, 5);
  slab(-34, -54, 68, 10, 5, 4, 14, { tone: "mid" }, 3, 0.5);
  slab(-34, 44, 68, 10, 5, 4, 14, { tone: "mid" }, 3, 0.5);
  slab(-38, -36, 76, 72, 16, 18, 78, { tone: "mid" }, 6, 1.2);
  slab(36, -26, 6, 52, 3, 40, 44, { tone: "lo" }, 3, 0.4); // panel depan gelap
  slab(-26, -38.5, 52, 3, 1.5, 34, 52, { tone: "hi", lit: true }, 2, 0); // lampu LED sisi
  slab(-26, 35.5, 52, 3, 1.5, 34, 52, { tone: "hi", lit: true }, 2, 0);
  // leher + kepala
  post(0, 0, 16, 96, 12, { tone: "lo" });
  slab(-32, -36, 64, 72, 16, 106, 46, { tone: "hi" }, 6, 1.4);
  slab(30, -28, 4, 56, 7, 112, 32, { tone: "lo" }, 3, 0); // layar
  slab(31.5, -17, 2.4, 10, 1.2, 121, 16, { tone: "hi", lit: true }, 2, 0); // mata
  slab(31.5, 7, 2.4, 10, 1.2, 121, 16, { tone: "hi", lit: true }, 2, 0);
  slab(-6, -39, 14, 78, 4, 150, 4, { tone: "mid" }, 2, 0); // pita merah (headphone)
  post(0, -38, 6, 122, 10, { tone: "hi", lit: true }, 14); // lampu telinga
  post(0, 38, 6, 122, 10, { tone: "hi", lit: true }, 14);

  // tray di belakang (−x): rak, dinding, sekat, slot obat
  slab(-92, -36, 56, 72, 6, 32, 6, { tone: "hi", lit: true }, 3, 0.6);
  slab(-94, -36, 4, 72, 2, 38, 24, { tone: "mid" }, 2, 0);
  slab(-92, -38, 56, 3, 1.5, 38, 14, { tone: "mid" }, 2, 0);
  slab(-92, 35, 56, 3, 1.5, 38, 14, { tone: "mid" }, 2, 0);
  slab(-70, -36, 3, 72, 1.5, 38, 10, { tone: "lo" }, 2, 0);
  post(-62, 14, 8, 38, 4, { tone: "lo" }, 16); // slot kosong
  if (pill) post(pill.x, pill.y, 8, pill.z, 5, { tone: "hi", lit: true }, 18);

  // tangan (jika ada): telapak + tiga jari, masuk dari belakang robot
  if (hand) {
    const { x, z } = hand;
    slab(x, -24, 34, 44, 12, z, 13, { tone: "mid" }, 4, 0.8);
    for (const [i, y] of [-22, -8, 6].entries()) slab(x + 32, y, 18 - i, 11, 5, z + 1, 9, { tone: "mid" }, 3, 0.4);
    slab(x - 22, -14, 24, 22, 8, z + 2, 9, { tone: "lo" }, 3, 0.4); // lengan
  }

  parts.sort((a, b) => depthOf(a.c, P) - depthOf(b.c, P));
  return floor.join("") + parts.map((p) => p.svg).join("");
}

/** Azimuth siklus putar: tahan, putar 180° ke belakang, tahan, putar kembali. t dalam detik. */
export function rotateAzimuth(t: number): number {
  const cycle = 10, k = ((t % cycle) + cycle) % cycle;
  const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const A0 = 22;
  if (k < 1) return A0;
  if (k < 4.6) return A0 + 180 * ease((k - 1) / 3.6);
  if (k < 6) return A0 + 180;
  if (k < 9.6) return A0 + 180 + 180 * ease((k - 6) / 3.6);
  return A0 + 360;
}

/** Siklus mengambil obat (6 dtk): tangan masuk, meraih, menarik obat keluar, jeda; obat muncul lagi. */
export function pickupPose(t: number): RobotPose {
  const cycle = 6, k = ((t % cycle) + cycle) % cycle;
  const lerp = (a: number, b: number, x: number) => a + (b - a) * Math.min(1, Math.max(0, x));
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const slot = { x: -62, y: -14, z: 36 };
  let hx: number, hz: number, pill: RobotPose["pill"] = slot;
  if (k < 1.4) { hx = lerp(-210, -104, smooth(k / 1.4)); hz = 62; }
  else if (k < 2.0) { hx = -104; hz = lerp(62, 44, smooth((k - 1.4) / 0.6)); }
  else if (k < 3.6) {
    const u = smooth((k - 2.0) / 1.6);
    hx = lerp(-104, -210, u); hz = lerp(44, 62, u);
    pill = { x: hx + 40, y: slot.y, z: hz - 6 };
  } else { hx = -210; hz = 62; pill = k < 5.2 ? null : slot; }
  return { az: 200, hand: { x: hx, z: hz }, pill };
}
