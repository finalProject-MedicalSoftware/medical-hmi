import { circleRing, lineSvg, onTop, radialTicks, ring, type Projection } from "./iso-kit";
import type { Expression } from "../../face/expressions";
import type { Handling, MealTiming, Route } from "../../meds/types";
import { addNevo, SCREEN, SHELF1_Z, SLOT } from "./nevo";
import { frontPlane, World, type Mat } from "./world";

/** Satu bingkai adegan: gambar SVG + (opsional) wajah yang ditempel di layar robot. */
export interface Frame { svg: string; face?: { expression: Expression; plane: string } | null }
export type Build = (t: number) => Frame;

const ease = (x: number) => x * x * (3 - 2 * x);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, x: number) => a + (b - a) * clamp(x);
const sin01 = (t: number, period: number, phase = 0) => 0.5 + 0.5 * Math.sin(((t / period) + phase) * Math.PI * 2);

function floorDisc(w: World, r: number, withTicks = false) {
  const P = w.P;
  w.post(0, 0, r, -3, 1, "dark", { steps: 64, halo: true, base: true });
  w.under(lineSvg(ring(0, 0, r - 8, 1.5, P, 64), { tone: "faint" }));
  if (withTicks) {
    const k = radialTicks(0, 0, r - 3, 72, 6, 1.5, [3, 7], P);
    w.under(lineSvg(k.minor, { tone: "faint" }) + lineSvg(k.major, { tone: "mid" }));
  }
}
function pulseRings(w: World, t: number, mat = "cyan" as "cyan" | "red", n = 3) {
  let s = "";
  for (let i = 0; i < n; i++) {
    const k = ((t / 2.2 + i / n) % 1);
    s += `<g opacity="${(1 - k).toFixed(2)}">${lineSvg(ring(0, 0, 70 + k * 80, 2, w.P, 56), { tone: mat === "red" ? "red" : "blue" })}</g>`;
  }
  w.under(s);
}
const face = (w: World, expression: Expression): Frame["face"] => ({ expression, plane: frontPlane(w.P, SCREEN.x, SCREEN.y0, SCREEN.y1, SCREEN.zTop, SCREEN.zBot) });
const orbit = (base: number, amp: number, t: number, period = 7) => base + amp * Math.sin((t / period) * Math.PI * 2);

/** Wajah 3D: robot menghadap, sedikit bergoyang (dipakai mode wajah 3D). */
export const faceRobot = (expression: Expression, blinkAz = 0): Build => (t) => {
  const w = new World(orbit(18, 9, t, 9) + blinkAz, 24, [200, 250]);
  floorDisc(w, 120);
  addNevo(w, { pillOnShelf: null });
  return { svg: w.flush(), face: face(w, expression) };
};

export const giveScene: Build = (t) => {
  const w = new World(orbit(20, 12, t), 26, [200, 250]);
  floorDisc(w, 126);
  const bob = sin01(t, 2.4);
  addNevo(w, { pillOnShelf: { x: SLOT.x, y: SLOT.y, z: SHELF1_Z } });
  // kapsul melayang naik dari rak: tanda "obat Anda"
  const k = (t / 3) % 1;
  w.post(-66 + 0, -12, 6, SHELF1_Z + 20 + k * 60, SHELF1_Z + 30 + k * 60 + bob * 2, "cyan", { steps: 14, bevel: 0 });
  return { svg: w.flush(), face: face(w, "greeting") };
};

/** Robot berputar 180°: kamera mengorbit, tray belakang berputar ke pasien. */
export const rotateScene: Build = (t) => {
  const cycle = 10, k = ((t % cycle) + cycle) % cycle;
  const A0 = 22;
  const az = k < 1 ? A0 : k < 4.6 ? A0 + 180 * ease((k - 1) / 3.6) : k < 6 ? A0 + 180 : k < 9.6 ? A0 + 180 + 180 * ease((k - 6) / 3.6) : A0 + 360;
  const w = new World(az, 28, [200, 250]);
  floorDisc(w, 138, true);
  addNevo(w);
  return { svg: w.flush(), face: Math.cos((az * Math.PI) / 180) > 0.05 ? face(w, "turning") : null };
};

/** Tangan masuk dari belakang, meraih obat dari rak 1 dan menariknya keluar. */
export const pickupScene: Build = (t) => {
  const cycle = 6, k = ((t % cycle) + cycle) % cycle;
  const w = new World(200, 28, [200, 250]);
  floorDisc(w, 138);
  let hx: number, hz: number, pill: { x: number; y: number; z: number } | null = { x: SLOT.x, y: SLOT.y, z: SHELF1_Z };
  if (k < 1.4) { hx = lerp(-230, -108, ease(k / 1.4)); hz = 150; }
  else if (k < 2.0) { hx = -108; hz = lerp(150, 132, ease((k - 1.4) / 0.6)); }
  else if (k < 3.6) { const u = ease((k - 2.0) / 1.6); hx = lerp(-108, -230, u); hz = lerp(132, 150, u); pill = { x: hx + 34, y: SLOT.y, z: hz - 16 }; }
  else { hx = -230; hz = 150; pill = k < 5.2 ? null : { x: SLOT.x, y: SLOT.y, z: SHELF1_Z }; }
  addNevo(w, { pillOnShelf: pill });
  w.box(hx, hx + 38, -26, 18, hz, hz + 14, "skin", { r: 8, steps: 4 });
  [-22, -8, 6].forEach((y, i) => w.box(hx + 36, hx + 56 - i * 2, y, y + 11, hz + 1, hz + 11, "skin", { r: 5 }));
  w.box(hx - 44, hx + 2, -14, 10, hz + 2, hz + 12, "skin", { r: 6 });
  return { svg: w.flush(), face: null };
};

export const thanksScene: Build = (t) => {
  const w = new World(orbit(20, 10, t, 6), 26, [200, 250]);
  floorDisc(w, 126);
  addNevo(w, { pillOnShelf: null });
  const mats: Mat[] = ["red", "cyan", "orange", "gold"];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + i, kk = ((t / 3.2 + i * 0.37) % 1);
    w.post(Math.cos(a) * (70 + (i % 3) * 14), Math.sin(a) * (70 + (i % 3) * 14), 3.5, 20 + kk * 190, 26 + kk * 190, mats[i % 4], { steps: 10, bevel: 0 });
  }
  return { svg: w.flush(), face: face(w, "happy") };
};

export const notCollectedScene: Build = (t) => {
  const w = new World(orbit(188, 14, t, 6), 28, [200, 250]);
  floorDisc(w, 126);
  pulseRings(w, t, "red", 2);
  addNevo(w);
  const hv = 6 + sin01(t, 1.2) * 8;
  w.post(-66, -12, 5, SHELF1_Z + 40, SHELF1_Z + 40 + hv, "red", { steps: 14, bevel: 0 }); // lonceng perawat berdenyut
  return { svg: w.flush(), face: Math.cos(((orbit(188, 14, t, 6)) * Math.PI) / 180) > 0.05 ? face(w, "sad") : null };
};

export const callScene: Build = (t) => {
  const w = new World(orbit(20, 8, t, 8), 26, [200, 250]);
  floorDisc(w, 126);
  pulseRings(w, t, "cyan", 3);
  addNevo(w, { pillOnShelf: null });
  return { svg: w.flush(), face: face(w, "calling") };
};

// ---------- adegan aturan pakai (meja kecil) ----------

function table(w: World, r = 112) {
  w.post(0, 0, r, -3, 2, "dark", { steps: 64, halo: true, base: true });
  w.post(0, 0, r - 5, 2, 5, "dark", { steps: 64, bevel: 0.3, base: true });
}
function tablet(w: World, x: number, y: number, z: number, capsule: boolean, r = 11) {
  if (capsule) { w.post(x, y, r * 0.8, z, z + r * 0.9, "red", { steps: 14 }); w.post(x, y, r * 0.8, z + r * 0.9, z + r * 1.8, "white", { steps: 14 }); }
  else { w.post(x, y, r, z, z + r * 0.45, "white", { steps: 18, bevel: 0.8 }); }
}
function glass(w: World, x: number, y: number, z: number) { w.post(x, y, 20, z, z + 4, "cyan", { steps: 22 }); w.post(x, y, 17, z + 4, z + 40, "cyan", { steps: 22, bevel: 0 }); }

export const whatScene = (amount: number, unit: string, route: Route): Build => (t) => {
  const w = new World(orbit(36, 10, t, 9), 34, [200, 178], 1.0);
  table(w);
  const capsule = /kaps/i.test(unit);
  const liquid = route === "DROPS" || /ml|tetes|sirup/i.test(unit);
  if (route === "INJECTION") {
    w.box(-52, 28, -7, 7, 14, 26, "white", { r: 5 }); w.box(28, 70, -2, 2, 18, 22, "dark", { r: 1, bevel: 0 }); w.box(-70, -52, -10, 10, 12, 28, "red", { r: 3 });
  } else if (route === "TOPICAL") {
    w.box(-45, 35, -14, 14, 8, 30, "orange", { r: 10, steps: 5 }); w.box(35, 52, -9, 9, 12, 26, "white", { r: 4 });
  } else if (route === "INHALE") {
    w.box(-18, 18, -14, 14, 8, 66, "white", { r: 8 }); w.box(-18, 46, -14, 14, 8, 28, "cyan", { r: 8 });
  } else if (liquid) {
    w.post(0, 0, 22, 8, 62, "orange", { steps: 22 }); w.post(0, 0, 14, 62, 76, "white", { steps: 16 });
    const k = (t / 1.4) % 1; w.post(0, 0, 3.5, 100 - k * 70, 106 - k * 70, "cyan", { steps: 10, bevel: 0 });
  } else {
    w.post(0, 0, 52, 5, 9, "cyan", { steps: 40, bevel: 0.3, base: true });
    const n = Math.min(8, Math.max(1, Math.round(amount)));
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (i / n) * Math.PI * 2, rr = n === 1 ? 0 : 24 + (n > 5 ? 10 : 0);
      const hop = Math.max(0, Math.sin((t * 2.2) - i * 0.6)) * 6;
      tablet(w, Math.cos(a) * rr, Math.sin(a) * rr, 9 + hop, capsule || route === "ORAL" && capsule);
    }
    if (route === "CHEW") w.post(80, 0, 12, 5, 40, "skin", { steps: 16 });
    if (route === "DISSOLVE") glass(w, 84, -12, 5);
  }
  return { svg: w.flush() };
};

export const timesScene = (times: number): Build => (t) => {
  const w = new World(40, 36, [200, 178], 1.0);
  table(w, 112);
  const P = w.P;
  const k = radialTicks(0, 0, 100, 48, 4, 6, [3, 7], P);
  w.under(lineSvg(k.minor, { tone: "faint" }) + lineSvg(k.major, { tone: "mid" }));
  const sweep = ((t / (1.0 * Math.max(2, times))) % 1) * Math.PI * 2;
  for (let i = 0; i < times; i++) {
    const a = (i / times) * Math.PI * 2 - Math.PI / 2;
    const near = 1 - clamp(Math.abs(((sweep - (a + Math.PI / 2) + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / 0.9);
    const hh = 10 + ease(1 - near) * 0 + near * 16;
    w.post(Math.cos(a) * 66, Math.sin(a) * 66, 15, 6, 6 + hh, near > 0.3 ? "cyan" : "white", { steps: 24 });
  }
  const ha = sweep - Math.PI / 2;
  w.box(Math.min(0, Math.cos(ha) * 46) - 3, Math.max(0, Math.cos(ha) * 46) + 3, Math.min(0, Math.sin(ha) * 46) - 3, Math.max(0, Math.sin(ha) * 46) + 3, 6, 10, "red", { r: 2 });
  w.post(0, 0, 8, 6, 14, "dark", { steps: 16 });
  return { svg: w.flush() };
};

export const mealScene = (timing: MealTiming): Build => (t) => {
  const w = new World(34, 34, [200, 178], 1.0);
  table(w);
  w.post(10, 0, 44, 5, 9, "white", { steps: 40, bevel: 0.3, base: true });
  w.post(10, 0, 26, 9, 17, "orange", { steps: 28 });
  w.post(-54, -40, 3, 5, 12, "dark", { steps: 8 }); w.post(-54, -40, 8, 5, 8, "white", { steps: 12 });
  const k = (t % 4) / 4;
  const pillAt = (x: number, y: number, z: number) => tablet(w, x, y, z, false, 10);
  if (timing === "BEFORE_MEAL") pillAt(lerp(-78, 62, 1 - Math.abs(k * 2 - 1)), 46, 5);
  else if (timing === "AFTER_MEAL") pillAt(lerp(62, -78, 1 - Math.abs(k * 2 - 1)), -52, 5);
  else if (timing === "WITH_MEAL") pillAt(10 + Math.sin(k * Math.PI * 2) * 6, Math.cos(k * Math.PI * 2) * 6, 18);
  else pillAt(78, 34, 5);
  return { svg: w.flush() };
};

export const calendarScene = (days: number): Build => (t) => {
  const w = new World(34, 38, [200, 178], 1.0);
  table(w, 120);
  const n = Math.min(28, Math.max(1, days));
  const cols = n > 14 ? 7 : Math.min(7, n), rows = Math.ceil(n / cols), gap = 24;
  const lit = Math.floor((t / 0.28) % (n + 4));
  for (let i = 0; i < n; i++) {
    const cx = ((i % cols) - (cols - 1) / 2) * gap, cy = (Math.floor(i / cols) - (rows - 1) / 2) * gap;
    const on = i < lit;
    w.box(cx - 10, cx + 10, cy - 10, cy + 10, 5, on ? 15 : 8, on ? "cyan" : "white", { r: 3 });
  }
  return { svg: w.flush() };
};

export const specialScene = (handling: Handling): Build => (t) => {
  const w = new World(32, 34, [200, 178], 1.0);
  table(w);
  const p = sin01(t, 1.6);
  if (handling === "COLD_CHAIN") {
    w.box(-44, 44, -34, 34, 5, 52, "cyan", { r: 8, steps: 4 }); w.box(-48, 48, -38, 38, 52, 60, "white", { r: 8, steps: 4 });
    for (let i = 0; i < 3; i++) w.box(-30 + i * 30, -16 + i * 30, -8, 6, 60, 66 + p * 8 + i * 2, "white", { r: 2 });
  } else if (handling === "CONTROLLED") {
    w.box(-44, 44, -34, 34, 5, 50, "dark", { r: 8, steps: 4 }); w.box(-10, 10, 34, 38, 22, 40, "gold", { r: 3 }); w.post(0, 38, 5, 22, 28, "gold", { steps: 10, bevel: 0 });
  } else if (handling === "HIGH_ALERT") {
    w.box(-44, 44, -34, 34, 5, 50, "red", { r: 8, steps: 4 });
    w.box(-5, 5, -5, 5, 56 + p * 6, 90 + p * 6, "red", { r: 2 }); w.post(0, 0, 6, 98 + p * 6, 106 + p * 6, "red", { steps: 12, bevel: 0 });
  } else {
    w.post(0, 0, 24, 5, 60, "orange", { steps: 24 }); w.post(0, 0, 15, 60, 74, "white", { steps: 16 });
  }
  return { svg: w.flush() };
};

/** Silang pandang kecil dipakai saat butuh P (utilitas ekspor untuk uji). */
export const _unused = (P: Projection) => [circleRing, onTop, P];
