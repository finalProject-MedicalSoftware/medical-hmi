import * as K from "../settings/iso/iso-kit";
import type { BriefPlacement } from "../meds/types";

/**
 * Gambar isometrik bagian BELAKANG robot NEVO untuk layar ambil obat: badan putih, panel belakang gelap,
 * dua rak (tray 1 atas, tray 2 bawah), enam kompartemen per rak kiri→kanan dilihat dari belakang,
 * nomor 1–6 di bibir rak. Hanya kompartemen pasien yang berwarna (hijau, berisi botol); tablet tidak tahu isi
 * kompartemen lain, jadi kompartemen lain digambar kosong. `taken` = sesudah konfirmasi ambil: kompartemen kosong.
 * Satuan dunia ≈ 4 mm. Hasil (string SVG) disimpan per posisi karena geometrinya statis.
 */
const W = 400, H = 600;
const BASE = { x: 0, y: 0, w: 120, d: 112, r: 16 };
const COL = { x: 0, y: 0, w: 120, d: 38, r: 14 };
const HEAD = { x: 14, y: 5, w: 92, d: 28, r: 12 };
const BIN = { x: 6, y: 40, w: 108, d: 66, r: 8 };
const PLATE = { x: 8, y: 38, w: 104, d: 73, r: 10 }, INSERT = { x: 13, y: 45, w: 94, d: 54, r: 6 };
const SHELF_Z: Record<1 | 2, number> = { 1: 198, 2: 118 };
const CUP_W = 13.6, CUP_GAP = 2.48, CUP_X0 = 15;
const cupPlan = (i: number) => ({ x: CUP_X0 + i * (CUP_W + CUP_GAP), y: 47, w: CUP_W, d: 50, r: 3 });

const P = K.fitProjection([...K.boxCorners(BASE, 0, 24), ...K.boxCorners(COL, 24, 280), ...K.boxCorners(HEAD, 280, 326)], W, H, { pad: 22, azimuth: 60, elevation: 27 });

function build(target: BriefPlacement, taken: boolean): string {
  const out: string[] = [];
  const solid = (paths: K.SolidPaths, o: K.SolidStyle = {}) => out.push(K.solidSvg(paths, o));
  const cls = (c: string, svg: string) => out.push(`<g class="${c}">${svg}</g>`);

  // lantai + sasis dengan ventilasi
  out.push(`<path class="iso-halo" d="${K.slabOf(K.insetPlan(BASE, -4), 0, 1, P).fill}"/>`);
  solid(K.slabOf(BASE, 0, 24, P, 10, 1.2), { tone: "mid", inner: K.lineSvg(K.sideSeam(BASE, 8, P, 10), { tone: "lo" }) + K.lineSvg(K.sideSeam(BASE, 19, P, 10), { tone: "faint" }) });
  for (let i = 0; i < 3; i++) solid(K.slabOf({ x: 36, y: 111.2, w: 48, d: 1.4, r: 0.7 }, 10 + i * 3.4, 1.4, P, 3), { tone: "lo", crease: "lo" });
  // badan, panel belakang, rel
  solid(K.slabOf(COL, 24, 252, P, 10, 1.2), { tone: "mid", inner: K.lineSvg(K.sideSeam(COL, 262, P, 10), { tone: "faint" }) });
  cls("panel", K.solidSvg(K.slabOf({ x: 10, y: 37, w: 100, d: 2.2, r: 2 }, 70, 196, P, 3), { tone: "lo", crease: "lo" }));
  for (const x of [17, 100]) solid(K.slabOf({ x, y: 38.8, w: 3, d: 1.6, r: 0.6 }, 80, 186, P, 2), { tone: "lo" });
  // kepala (tablet menghadap depan; dari belakang terlihat cangkangnya)
  solid(K.slabOf({ x: 40, y: 12, w: 40, d: 14, r: 5 }, 276, 6, P, 4), { tone: "lo" });
  solid(K.slabOf(HEAD, 282, 44, P, 10, 1.2), { tone: "mid", inner: K.lineSvg(K.sideSeam(HEAD, 304, P, 10), { tone: "faint" }) });
  out.push(K.dotsSvg(K.pointsAt([[30, 33, 316], [90, 33, 316]], P), { size: 0.55, tone: "mid" }));
  // bak bawah bertutup
  solid(K.slabOf(BIN, 24, 44, P, 8, 0.8), { tone: "mid" });
  out.push(K.lineSvg(K.planOutline(K.insetPlan(BIN, 4), 68, P, 8), { tone: "lo" }));
  cls("hole", K.solidSvg(K.slabOf({ x: 44, y: 96, w: 32, d: 5, r: 2.5 }, 67.6, 0.4, P, 4), { flat: true, tone: "lo", crease: "lo" }));

  for (const trayNo of [2, 1] as const) {
    const z = SHELF_Z[trayNo];
    for (const x of [16, 100]) solid(K.slabOf({ x, y: 38, w: 4, d: 14, r: 1 }, z - 9, 9, P, 2), { tone: "lo" });
    solid(K.slabOf(PLATE, z, 5, P, 8, 1), { tone: "mid" });
    out.push(K.dotsSvg(K.pointsAt(K.corners(PLATE, 4.5).map(([x, y]) => [x, y, z + 5] as K.Point3), P), { size: 0.5, tone: "mid" }));
    solid(K.slabOf(INSERT, z + 5, 3, P, 6, 0.6), { tone: "lo" });
    solid(K.slabOf({ x: 15, y: 108.6, w: 90, d: 2.2, r: 1.1 }, z + 5, 3, P, 3, 0.3), { tone: "mid" });
    for (let i = 0; i < 6; i++) {
      const c = cupPlan(i), hit = trayNo === target.tray && i + 1 === target.compartment;
      out.push(`<g class="${hit ? "num hit" : "num"}">${K.faceTextSvg(K.topMatrix([c.x + c.w / 2, 106.4], z + 5, P, "x"), String(i + 1), { size: 6.4, tone: hit ? "hi" : "mid", anchor: "middle" })}</g>`);
    }
    const order = [0, 1, 2, 3, 4, 5].sort((a, b) => K.depthOf([cupPlan(a).x, 73, z], P) - K.depthOf([cupPlan(b).x, 73, z], P));
    for (const i of order) {
      const c = cupPlan(i), top = z + 24, hit = trayNo === target.tray && i + 1 === target.compartment;
      out.push(`<g class="${hit ? "cup hit" : "cup"}">`);
      solid(K.slabOf(c, z + 8, 16, P, 3, 0.5), { tone: hit ? "hi" : "mid", lit: hit });
      cls("hole", K.solidSvg(K.slabOf(K.insetPlan(c, 1.5), top - 0.4, 0.4, P, 3), { flat: true, tone: "lo", crease: "lo" }));
      if (hit && !taken) {
        const cx = c.x + c.w / 2;
        for (const cy of [62, 82]) {
          out.push(`<g class="med">`);
          solid(K.cylinder(cx, cy, 4.3, top - 0.4, 7, P, 20), { tone: "hi" });
          solid(K.cylinder(cx, cy, 3.1, top + 6.6, 2.6, P, 18, 0.3), { tone: "hi" });
          out.push(`</g>`);
        }
      }
      out.push(`</g>`);
    }
  }
  const where = `kompartemen ${target.compartment} pada tray ${target.tray} (${target.tray === 1 ? "atas" : "bawah"})`;
  const label = `Bagian belakang robot: dua rak, masing-masing enam kompartemen. ${taken ? `Obat di ${where} sudah diambil.` : `Obat Anda di ${where}, berwarna hijau.`}`;
  return K.figureSvg({ width: W, height: H, label, body: out });
}

const cache = new Map<string, string>();
export function traySvg(target: BriefPlacement, taken = false): string {
  const key = `${target.tray}-${target.compartment}-${taken ? 1 : 0}`;
  let svg = cache.get(key);
  if (!svg) { svg = build(target, taken); cache.set(key, svg); }
  return svg;
}
