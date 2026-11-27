/**
 * Geometri statis "meja uji sambungan" (Pengaturan → Koneksi): tablet HMI di cradle → gateway medical-ws
 * (kotak rak dengan kunci 6 pin = kode pairing 6 digit) → robot NEVO. Bangku diletakkan sepanjang sumbu lokal u
 * (horizontal di layar pada azimuth 45°), v ke arah penonton, z ke atas. Dibangun sekali; React hanya mengganti
 * status (warna lampu, posisi pin, aliran) — bentuknya tidak dibangun ulang per frame.
 */
import {
  cylinder, extrude, fitProjection, iso, pathOf, joinPaths,
  type Flat, type Plane, type Point3, type Projection, type SolidPaths,
} from "./iso-kit";

const R2 = Math.SQRT1_2;
/** lokal (u sepanjang bangku, v ke penonton, z) → dunia */
export const W = (u: number, v: number, z: number): Point3 => [(u + v) * R2, (v - u) * R2, z];
const WP = (u: number, v: number): Plane => [(u + v) * R2, (v - u) * R2];

/** persegi panjang membulat di bidang lantai lokal → cincin dunia */
function ringLocal(uc: number, vc: number, w: number, d: number, r: number, steps = 6): Plane[] {
  const out: Plane[] = [];
  const hw = w / 2, hd = d / 2, rr = Math.min(r, hw, hd);
  const cs: [number, number, number][] = [[hw - rr, -hd + rr, -Math.PI / 2], [hw - rr, hd - rr, 0], [-hw + rr, hd - rr, Math.PI / 2], [-hw + rr, -hd + rr, Math.PI]];
  for (const [cu, cv, a0] of cs) {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2);
      out.push(WP(uc + cu + Math.cos(a) * rr, vc + cv + Math.sin(a) * rr));
    }
  }
  return out;
}

export interface Box { uc: number; vc: number; w: number; d: number; r: number; z: number; h: number }
const boxPaths = (b: Box, P: Projection, bevel = 0, steps = 6) => extrude(ringLocal(b.uc, b.vc, b.w, b.d, b.r, steps), b.z, b.h, P, { bevel });
const cyl = (u: number, v: number, r: number, z: number, h: number, P: Projection, steps = 28, bevel = 0) => {
  const [x, y] = WP(u, v);
  return cylinder(x, y, r, z, h, P, steps, bevel);
};
const P3 = (P: Projection) => (u: number, v: number, z: number): Flat => iso(W(u, v, z), P);

/** lingkaran di bidang muka depan (v tetap) */
function faceCircle(u: number, v: number, z: number, r: number, P: Projection, steps = 18): string {
  const pts: Flat[] = [];
  for (let i = 0; i < steps; i++) { const a = (i / steps) * Math.PI * 2; pts.push(iso(W(u + Math.cos(a) * r, v, z + Math.sin(a) * r), P)); }
  return pathOf(pts, true);
}
/** persegi di bidang muka depan */
const faceRect = (u0: number, u1: number, z0: number, z1: number, v: number, P: Projection) =>
  pathOf([iso(W(u0, v, z0), P), iso(W(u1, v, z0), P), iso(W(u1, v, z1), P), iso(W(u0, v, z1), P)], true);
/** slot tertutup (ventilasi) di muka depan */
function faceSlot(u0: number, u1: number, z: number, hgt: number, v: number, P: Projection) {
  const r = hgt / 2, pts: Flat[] = [];
  for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 + (i / 6) * Math.PI; pts.push(iso(W(u0 + r + Math.cos(a) * r, v, z + Math.sin(a) * r), P)); }
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI; pts.push(iso(W(u1 - r + Math.cos(a) * r, v, z + Math.sin(a) * r), P)); }
  return pathOf(pts, true);
}
const seg = (P: Projection, a: Point3, b: Point3) => pathOf([iso(a, P), iso(b, P)]);
const onTopLocal = (P: Projection, pts: [number, number][], z: number, closed = false) => pathOf(pts.map(([u, v]) => iso(W(u, v, z), P)), closed);

export const BZ = 16; // tinggi permukaan bangku
const BENCH: Box = { uc: 0, vc: 0, w: 360, d: 96, r: 10, z: 6, h: 10 };
const CRADLE: Box = { uc: -122, vc: 4, w: 104, d: 34, r: 5, z: BZ, h: 6 };
const TABLET: Box = { uc: -126, vc: -4, w: 78, d: 6, r: 2, z: BZ + 6, h: 54 };
const GATE: Box = { uc: 0, vc: -4, w: 86, d: 54, r: 4, z: BZ, h: 34 };
const LOCK: Box = { uc: 0, vc: -2, w: 50, d: 16, r: 3, z: BZ + 34, h: 6 };
const HEAD: Box = { uc: 124, vc: -6, w: 44, d: 9, r: 3, z: BZ + 58, h: 30 };
export const PIN_US = [-15, -9, -3, 3, 9, 15];
export const PIN_Z = LOCK.z + LOCK.h; // dasar pin
export const PIN_H = 9; // tinggi pin saat sejajar (garis geser)

export interface Bench {
  P: Projection; width: number; height: number;
  halo: string;
  feet: SolidPaths[]; bench: SolidPaths; benchLines: { groove: string; ruler: string; rulerMajor: string; label: string; labelRules: string; screws: Flat[] };
  cradle: SolidPaths; cradleLip: SolidPaths; thumb: SolidPaths; thumbKnurl: string; usbPort: string;
  tablet: SolidPaths; screen: string; screenEyes: string[]; tabletLamp: SolidPaths;
  puck: SolidPaths; antennaT: SolidPaths; tipT: Flat;
  gate: SolidPaths; gatePanel: string; gateVents: string; gateLamps: string[];
  antennaG1: SolidPaths; antennaG2: SolidPaths; tipG1: Flat; tipG2: Flat;
  lock: SolidPaths; lockLabel: string; keySlot: string; pin: (i: number, h: number) => SolidPaths; bar: SolidPaths; barLift: (dz: number) => string;
  dupKey: SolidPaths;
  robotBase: SolidPaths; bumper: string; ledBand: string; estop: SolidPaths; estopCap: SolidPaths;
  column: SolidPaths; tray: SolidPaths; trayLip: string; medBox: SolidPaths; medCross: string;
  neck: SolidPaths; head: SolidPaths; headScreen: string; headEyes: string[]; antennaR: SolidPaths; tipR: Flat;
  usbCable: { from: Flat; via: Flat[]; to: Flat };
  arcs: { tabletGate: string; gateRobot: string; tabletRobot: string };
  robotPort: string;
}

/** busur radio antar dua ujung antena (lengkung ke atas, di layar) */
function arc(a: Flat, b: Flat, lift: number) {
  const mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - lift;
  const pts: Flat[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    pts.push([u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * my + t * t * b[1]]);
  }
  return pathOf(pts);
}

export function buildBench(width = 640, height = 360): Bench {
  const fitPts: Point3[] = [];
  for (const [u, v] of [[-180, -48], [180, -48], [180, 48], [-180, 48]] as const) { fitPts.push(W(u, v, 0), W(u, v, BZ)); }
  fitPts.push(W(124, -6, HEAD.z + HEAD.h + 22), W(-126, -4, TABLET.z + TABLET.h + 4), W(-30, -26, BZ + 64));
  const P = fitProjection(fitPts, width, height, { pad: 18, azimuth: 45, elevation: 30 });
  const p = P3(P);

  // --- bangku
  const feet = ([[-160, -36], [160, -36], [-160, 36], [160, 36]] as const).map(([u, v]) => cyl(u, v, 6, 0, 6, P, 20));
  const bench = boxPaths(BENCH, P, 1.2, 8);
  const groove = joinPaths([onTopLocal(P, [[-172, -40], [172, -40], [172, 40], [-172, 40]], BZ, true)]);
  const ticks: string[] = [], major: string[] = [];
  for (let u = -170; u <= 170; u += 10) {
    const isMajor = u % 50 === 0;
    (isMajor ? major : ticks).push(onTopLocal(P, [[u, 48], [u, isMajor ? 42 : 45]], BZ));
  }
  const vFront = BENCH.vc + BENCH.d / 2;
  const label = faceRect(-26, 26, 8, 14, vFront, P);
  const labelRules = joinPaths([seg(P, W(-22, vFront, 12.4), W(10, vFront, 12.4)), seg(P, W(-22, vFront, 10.8), W(18, vFront, 10.8)), seg(P, W(-22, vFront, 9.4), W(2, vFront, 9.4))]);
  const screws = [W(-168, -38, BZ), W(168, -38, BZ), W(-168, 38, BZ), W(168, 38, BZ), W(-24, vFront, 11), W(24, vFront, 11)].map((q) => iso(q, P));

  // --- cradle + tablet
  const cradle = boxPaths(CRADLE, P, 0.8);
  const cradleLip = boxPaths({ uc: -126, vc: 6, w: 82, d: 5, r: 1.5, z: CRADLE.z + CRADLE.h, h: 5 }, P, 0.4, 3);
  const thumb = cyl(-162, 12, 3.4, CRADLE.z + CRADLE.h, 5, P, 18, 0.4);
  const thumbKnurl = (() => {
    const out: string[] = []; const [x, y] = WP(-162, 12);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 4 + (i / 8) * Math.PI; // separuh depan
      const px = x + Math.cos(a) * 3.4, py = y + Math.sin(a) * 3.4;
      out.push(pathOf([iso([px, py, CRADLE.z + CRADLE.h + 0.6], P), iso([px, py, CRADLE.z + CRADLE.h + 4.4], P)]));
    }
    return joinPaths(out);
  })();
  const cradleFront = CRADLE.vc + CRADLE.d / 2;
  const usbPort = faceRect(-100, -92, BZ + 1.6, BZ + 4.2, cradleFront, P);
  const tablet = boxPaths(TABLET, P, 0.6, 4);
  const tvF = TABLET.vc + TABLET.d / 2;
  const screen = faceRect(TABLET.uc - 34, TABLET.uc + 34, TABLET.z + 5, TABLET.z + TABLET.h - 5, tvF, P);
  const screenEyes = [faceCircle(TABLET.uc - 11, tvF, TABLET.z + 30, 5.2, P), faceCircle(TABLET.uc + 11, tvF, TABLET.z + 30, 5.2, P)];
  const tabletLamp = cyl(TABLET.uc + 30, TABLET.vc, 1.8, TABLET.z + TABLET.h, 1.2, P, 14);
  const puck = cyl(-78, 4, 7, CRADLE.z + CRADLE.h, 4, P, 24, 0.5);
  const antennaT = cyl(-78, 4, 1.2, CRADLE.z + CRADLE.h + 4, 34, P, 10);
  const tipT = p(-78, 4, CRADLE.z + CRADLE.h + 38);

  // --- gateway
  const gate = boxPaths(GATE, P, 1.2, 5);
  const gvF = GATE.vc + GATE.d / 2;
  const gatePanel = faceRect(-39, 39, BZ + 4, BZ + 30, gvF, P);
  const gateVents = joinPaths([0, 1, 2, 3, 4].map((i) => faceSlot(-34, -6, BZ + 9 + i * 4.2, 2, gvF, P)));
  const gateLamps = [14, 22, 30].map((u) => faceCircle(u, gvF, BZ + 21, 1.9, P, 14));
  const antennaG1 = cyl(-32, -24, 1.3, GATE.z + GATE.h, 30, P, 10);
  const antennaG2 = cyl(32, -24, 1.3, GATE.z + GATE.h, 30, P, 10);
  const tipG1 = p(-32, -24, GATE.z + GATE.h + 30), tipG2 = p(32, -24, GATE.z + GATE.h + 30);
  const lock = boxPaths(LOCK, P, 0.6, 3);
  const lvF = LOCK.vc + LOCK.d / 2;
  const keySlot = faceSlot(-20, -10, LOCK.z + 3, 1.4, lvF, P);
  const lockLabel = joinPaths([onTopLocal(P, [[-30, 14], [-6, 14]], GATE.z + GATE.h), onTopLocal(P, [[-30, 17], [-12, 17]], GATE.z + GATE.h)]);
  const pin = (i: number, h: number) => cyl(PIN_US[i], LOCK.vc, 2, PIN_Z, Math.max(0.6, h), P, 16, 0.3);
  const bar = boxPaths({ uc: 0, vc: LOCK.vc, w: 40, d: 5, r: 1.5, z: PIN_Z + PIN_H, h: 3 }, P, 0.4, 3);
  const barLift = (dz: number) => { const a = iso([0, 0, 0], P), b = iso([0, 0, dz], P); return `translate(${(b[0] - a[0]).toFixed(1)} ${(b[1] - a[1]).toFixed(1)})`; };
  const dupKey = boxPaths({ uc: -15, vc: lvF + 7, w: 9, d: 14, r: 1, z: LOCK.z + 1.6, h: 3 }, P, 0.3, 2);

  // --- robot
  const robotBase = cyl(124, 4, 32, BZ, 13, P, 64, 1);
  const [rx, ry] = WP(124, 4);
  const frontArc = (z: number, r = 32) => {
    const pts: Flat[] = [];
    for (let i = 0; i <= 40; i++) { const a = Math.PI / 4 - Math.PI / 2 + (i / 40) * Math.PI; pts.push(iso([rx + Math.cos(a + Math.PI / 2) * r, ry + Math.sin(a + Math.PI / 2) * r, z], P)); }
    return pathOf(pts);
  };
  const bumper = frontArc(BZ + 4);
  const ledBand = frontArc(BZ + 8.5);
  const estop = cyl(146, -14, 4.6, BZ + 13, 2.4, P, 20);
  const estopCap = cyl(146, -14, 3.6, BZ + 15.4, 2.2, P, 20, 0.4);
  const column = cyl(124, 4, 8, BZ + 13, 36, P, 28);
  const tray = cyl(124, 4, 25, BZ + 49, 3.5, P, 56, 0.8);
  const trayLip = (() => {
    const pts: Flat[] = [];
    for (let i = 0; i <= 40; i++) { const a = Math.PI / 4 - Math.PI / 2 + (i / 40) * Math.PI; pts.push(iso([rx + Math.cos(a + Math.PI / 2) * 25, ry + Math.sin(a + Math.PI / 2) * 25, BZ + 50.8], P)); }
    return pathOf(pts);
  })();
  const medBox = boxPaths({ uc: 120, vc: 16, w: 16, d: 11, r: 1.2, z: BZ + 52.5, h: 8 }, P, 0.4, 3);
  const mvF = 16 + 5.5;
  const medCross = joinPaths([seg(P, W(120, mvF, BZ + 54.5), W(120, mvF, BZ + 58.5)), seg(P, W(118, mvF, BZ + 56.5), W(122, mvF, BZ + 56.5))]);
  const neck = cyl(124, -6, 4, BZ + 52.5, 6, P, 16);
  const head = boxPaths(HEAD, P, 0.8, 4);
  const hvF = HEAD.vc + HEAD.d / 2;
  const headScreen = faceRect(HEAD.uc - 18, HEAD.uc + 18, HEAD.z + 4, HEAD.z + HEAD.h - 4, hvF, P);
  const headEyes = [faceCircle(HEAD.uc - 8, hvF, HEAD.z + 16, 3.6, P), faceCircle(HEAD.uc + 8, hvF, HEAD.z + 16, 3.6, P)];
  const antennaR = cyl(138, -6, 1.2, HEAD.z + HEAD.h, 20, P, 10);
  const tipR = p(138, -6, HEAD.z + HEAD.h + 20);
  const robotPort = faceRect(98, 104, BZ + 1.6, BZ + 4, 4 + 30.6, P);

  // --- kabel USB: port cradle → alur depan bangku → port robot
  const usbCable = { from: p(-96, cradleFront, BZ + 1.6), via: [p(-96, 40, BZ), p(88, 40, BZ)], to: p(101, 34.6, BZ + 1.6) };
  const arcs = { tabletGate: arc(tipT, tipG1, 26), gateRobot: arc(tipG2, tipR, 22), tabletRobot: arc(tipT, tipR, 92) };
  const halo = boxPaths({ ...BENCH, z: 0, h: 1 }, P).fill;

  return {
    P, width, height, halo, feet, bench, benchLines: { groove, ruler: joinPaths(ticks), rulerMajor: joinPaths(major), label, labelRules, screws },
    cradle, cradleLip, thumb, thumbKnurl, usbPort, tablet, screen, screenEyes, tabletLamp, puck, antennaT, tipT,
    gate, gatePanel, gateVents, gateLamps, antennaG1, antennaG2, tipG1, tipG2,
    lock, lockLabel, keySlot, pin, bar, barLift, dupKey,
    robotBase, bumper, ledBand, estop, estopCap, column, tray, trayLip, medBox, medCross, neck, head, headScreen, headEyes, antennaR, tipR,
    usbCable, arcs, robotPort,
  };
}

/**
 * Kunci pairing kecil (kartu pemulihan): blok kunci dengan 6 pin = 6 digit kode. Pin naik ke garis geser saat
 * digitnya diketik; keenamnya sejajar → batang turun dan menyala. Gambaran saja, bukan kode sebenarnya.
 */
export interface LockMini {
  P: Projection; width: number; height: number; halo: string;
  base: SolidPaths; block: SolidPaths; slot: string; screws: Flat[]; label: string;
  pin: (i: number, h: number) => SolidPaths; bar: SolidPaths; barLift: (dz: number) => string;
}
export const MINI_PIN_H = 12;
export function buildLockMini(width = 300, height = 170): LockMini {
  const pts: Point3[] = [];
  for (const [u, v] of [[-62, -22], [62, -22], [62, 22], [-62, 22]] as const) pts.push(W(u, v, 0), W(u, v, 40));
  const P = fitProjection(pts, width, height, { pad: 10, azimuth: 45, elevation: 30 });
  const base = boxPaths({ uc: 0, vc: 0, w: 124, d: 44, r: 6, z: 0, h: 5 }, P, 0.8, 6);
  const block = boxPaths({ uc: 0, vc: -2, w: 96, d: 26, r: 4, z: 5, h: 16 }, P, 0.8, 4);
  const vF = -2 + 13;
  const slot = faceSlot(-40, -22, 11, 2, vF, P);
  const label = joinPaths([seg(P, W(8, vF, 15.5), W(36, vF, 15.5)), seg(P, W(8, vF, 12.5), W(28, vF, 12.5))]);
  const screws = [W(-56, 18, 5), W(56, 18, 5), W(-56, -18, 5), W(56, -18, 5)].map((q) => iso(q, P));
  const us = [-30, -18, -6, 6, 18, 30];
  const pin = (i: number, h: number) => cyl(us[i], -2, 3.6, 21, Math.max(0.8, h), P, 18, 0.4);
  const bar = boxPaths({ uc: 0, vc: -2, w: 74, d: 7, r: 2, z: 21 + MINI_PIN_H, h: 3.5 }, P, 0.4, 3);
  const barLift = (dz: number) => { const a = iso([0, 0, 0], P), b = iso([0, 0, dz], P); return `translate(${(b[0] - a[0]).toFixed(1)} ${(b[1] - a[1]).toFixed(1)})`; };
  const halo = boxPaths({ uc: 0, vc: 0, w: 124, d: 44, r: 6, z: 0, h: 1 }, P).fill;
  return { P, width, height, halo, base, block, slot, screws, label, pin, bar, barLift };
}
