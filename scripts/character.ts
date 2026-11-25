/**
 * Generator karakter 3D (pasien & perawat) — dibuat dari kode, bukan aset luar.
 * Bentuk = SDF (round-cone + bola, smooth-union) → marching cubes → satu kulit mulus tanpa sambungan,
 * pose T (lengan lurus ke samping) + rangka 17 tulang + bobot kulit dari bentuk pembuat tiap bagian, warna per bagian (vertex color).
 * Pakai: npm run character   → public/models3d/{patient,nurse}.glb
 * Satuan meter, kaki di y=0, menghadap +z, kanan karakter = -x.
 */
import { Document, NodeIO } from "@gltf-transform/core";
import { prune, simplify, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import * as THREE from "three";
import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";

type V3 = [number, number, number];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/* ------------------------------------------------------------------ rangka (pose T) */
export const BONES: { name: string; parent: string | null; at: V3 }[] = [
  { name: "hips", parent: null, at: [0, 0.5, 0] },
  { name: "spine", parent: "hips", at: [0, 0.62, 0] },
  { name: "chest", parent: "spine", at: [0, 0.74, 0] },
  { name: "neck", parent: "chest", at: [0, 0.86, 0] },
  { name: "head", parent: "neck", at: [0, 0.92, 0] },
  { name: "upperArm_R", parent: "chest", at: [-0.14, 0.81, 0] },
  { name: "foreArm_R", parent: "upperArm_R", at: [-0.33, 0.81, 0] },
  { name: "hand_R", parent: "foreArm_R", at: [-0.49, 0.81, 0] },
  { name: "upperArm_L", parent: "chest", at: [0.14, 0.81, 0] },
  { name: "foreArm_L", parent: "upperArm_L", at: [0.33, 0.81, 0] },
  { name: "hand_L", parent: "foreArm_L", at: [0.49, 0.81, 0] },
  { name: "thigh_R", parent: "hips", at: [-0.085, 0.49, 0] },
  { name: "shin_R", parent: "thigh_R", at: [-0.085, 0.27, 0] },
  { name: "foot_R", parent: "shin_R", at: [-0.085, 0.07, 0] },
  { name: "thigh_L", parent: "hips", at: [0.085, 0.49, 0] },
  { name: "shin_L", parent: "thigh_L", at: [0.085, 0.27, 0] },
  { name: "foot_L", parent: "shin_L", at: [0.085, 0.07, 0] },
];
const B = Object.fromEntries(BONES.map((b) => [b.name, b.at])) as Record<string, V3>;
const boneIndex = (n: string) => BONES.findIndex((b) => b.name === n);

/* ------------------------------------------------------------------ SDF */
type Prim = { d: (p: V3) => number; color: string; bone: string; k: number };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function roundCone(a: V3, b: V3, r1: number, r2: number) {
  const ba: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (p: V3) => {
    const pa: V3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const y = dot(pa, ba), z = y - l2;
    const q: V3 = [pa[0] * l2 - ba[0] * y, pa[1] * l2 - ba[1] * y, pa[2] * l2 - ba[2] * y];
    const x2 = dot(q, q), y2 = y * y * l2, z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  };
}
const sphere = (c: V3, r: number, s: V3 = [1, 1, 1]) => (p: V3) => {
  // elipsoid kira-kira (cukup untuk bentuk lembut)
  const q: V3 = [(p[0] - c[0]) / s[0], (p[1] - c[1]) / s[1], (p[2] - c[2]) / s[2]];
  return (Math.hypot(...q) - r) * Math.min(...s);
};
function smin(a: number, b: number, k: number): [number, number] {
  if (k <= 0) return a < b ? [a, 0] : [b, 1];
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  const m = Math.min(a, b) - h * h * k * 0.25;
  const t = a < b ? 0.5 * h * 0.5 : 1 - 0.5 * h * 0.5; // bobot warna ke b
  return [m, t];
}

interface Look { name: string; shirt: string; pants: string; skin: string; hair: string; shoe: string; cap?: string; longSleeve: boolean }

function prims(L: Look): Prim[] {
  const P: Prim[] = [];
  const add2 = (d: Prim["d"], color: string, bone: string, k = 0.03) => P.push({ d, color, bone, k });
  // badan & panggul
  add2(roundCone([0, 0.52, 0], [0, 0.78, 0], 0.155, 0.14), L.shirt, "spine", 0.05);
  add2(sphere([0, 0.7, 0.01], 0.15, [1.05, 1, 0.92]), L.shirt, "chest", 0.06);
  add2(sphere([0, 0.49, 0], 0.145, [1.05, 0.8, 0.95]), L.pants, "hips", 0.05);
  add2(roundCone([-0.13, 0.8, 0], [0.13, 0.8, 0], 0.075, 0.075), L.shirt, "chest", 0.06);
  add2(roundCone([0, 0.82, 0], [0, 0.93, 0.005], 0.05, 0.048), L.skin, "neck", 0.03);
  // kepala chibi: tengkorak + pipi + telinga + hidung
  const H: V3 = [0, 1.06, 0];
  add2(sphere(H, 0.18, [1, 1.02, 0.97]), L.skin, "head", 0.02);
  for (const s of [-1, 1]) {
    add2(sphere(add(H, [s * 0.075, -0.065, 0.085]), 0.085), L.skin, "head", 0.05);
    add2(sphere(add(H, [s * 0.178, -0.005, -0.005]), 0.042, [0.55, 1, 0.85]), L.skin, "head", 0.015);
  }
  add2(sphere(add(H, [0, -0.03, 0.178]), 0.024, [1, 0.85, 1]), L.skin, "head", 0.02);
  // rambut (atau topi perawat + sanggul)
  const faceCut = (p: V3) => Math.max(0.05 - p[2], p[1] - (H[1] + 0.075)); // daerah wajah depan-bawah (negatif = di dalam)
  if (L.cap) {
    add2((p) => Math.max(sphere(add(H, [0, 0.02, -0.005]), 0.194)(p), -faceCut(p), H[1] - 0.02 - p[1]), L.cap, "head", 0.006);
    add2(sphere(add(H, [0, -0.04, -0.19]), 0.07), L.hair, "head", 0.02);
  } else {
    add2((p) => Math.max(sphere(add(H, [0, 0.025, -0.012]), 0.197)(p), -faceCut(p)), L.hair, "head", 0.006);
    for (const [x, y, z, r] of [[-0.09, 0.105, 0.135, 0.058], [-0.02, 0.125, 0.15, 0.06], [0.06, 0.115, 0.145, 0.058], [0.13, 0.07, 0.11, 0.05], [-0.15, 0.05, 0.1, 0.05]] as const) {
      add2(sphere(add(H, [x, y, z]), r, [1, 0.8, 0.7]), L.hair, "head", 0.02);
    }
    add2(roundCone(add(H, [0, 0.0, -0.11]), add(H, [0, -0.12, -0.13]), 0.13, 0.1), L.hair, "head", 0.03);
  }
  // lengan pose T + tangan (telapak, jari menyatu, ibu jari ke depan)
  for (const [s, side] of [[-1, "R"], [1, "L"]] as const) {
    const sh = B[`upperArm_${side}`], el = B[`foreArm_${side}`], wr = B[`hand_${side}`];
    add2(roundCone(sh, el, 0.062, 0.052), L.shirt, `upperArm_${side}`, 0.03);
    add2(roundCone(el, add(wr, [-s * 0.01, 0, 0]), 0.052, 0.044), L.longSleeve ? L.shirt : L.skin, `foreArm_${side}`, 0.025);
    add2(sphere(add(wr, [s * 0.045, 0, 0.005]), 0.048, [1, 0.8, 0.62]), L.skin, `hand_${side}`, 0.02);
    add2(roundCone(add(wr, [s * 0.07, 0, 0.005]), add(wr, [s * 0.115, -0.003, 0.008]), 0.034, 0.026), L.skin, `hand_${side}`, 0.02);
    add2(roundCone(add(wr, [s * 0.035, -0.002, 0.03]), add(wr, [s * 0.07, 0, 0.06]), 0.017, 0.014), L.skin, `hand_${side}`, 0.012);
  }
  // kaki + sandal
  for (const side of ["R", "L"] as const) {
    const hp = B[`thigh_${side}`], kn = B[`shin_${side}`], an = B[`foot_${side}`];
    add2(roundCone(hp, kn, 0.085, 0.068), L.pants, `thigh_${side}`, 0.04);
    add2(roundCone(kn, an, 0.068, 0.058), L.pants, `shin_${side}`, 0.03);
    add2(roundCone(add(an, [0, -0.02, -0.02]), add(an, [0, -0.03, 0.11]), 0.055, 0.05), L.shoe, `foot_${side}`, 0.02);
  }
  return P;
}

/* ------------------------------------------------------------------ marching cubes → glTF berangka */
const RES = 136, C: V3 = [0, 0.64, 0], HALF = 0.68;

async function build(L: Look, out: string) {
  const P = prims(L);
  const cols = P.map((p) => new THREE.Color(p.color));
  const mc = new MarchingCubes(RES, new THREE.MeshBasicMaterial(), false, true, 400000);
  mc.isolation = 0;
  const N = RES, half = N / 2;
  const toW = (i: number, c: number) => ((i - half) / half) * HALF + c;
  const pt: V3 = [0, 0, 0];
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    pt[0] = toW(x, C[0]); pt[1] = toW(y, C[1]); pt[2] = toW(z, C[2]);
    let d = 1e9, cr = 0, cg = 0, cb = 0;
    for (let i = 0; i < P.length; i++) {
      const di = P[i].d(pt);
      if (d > 1e8) { d = di; cr = cols[i].r; cg = cols[i].g; cb = cols[i].b; continue; }
      const [m, t] = smin(d, di, P[i].k);
      // warna tegas: campur hanya di lipatan tipis
      const w = t > 0.5 ? Math.min(1, (t - 0.5) * 4 + 0.5) : Math.max(0, (t - 0.5) * 4 + 0.5);
      cr += (cols[i].r - cr) * w; cg += (cols[i].g - cg) * w; cb += (cols[i].b - cb) * w;
      d = m;
    }
    const idx = x + y * N + z * N * N;
    mc.field[idx] = -d * 400; // di dalam = positif (permukaan pada isolation 0)
    mc.palette[idx * 3] = cr; mc.palette[idx * 3 + 1] = cg; mc.palette[idx * 3 + 2] = cb;
  }
  mc.update();
  const n = mc.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) pos[i * 3 + a] = mc.positionArray[i * 3 + a] * HALF + C[a];
    const nx = mc.normalArray[i * 3], ny = mc.normalArray[i * 3 + 1], nz = mc.normalArray[i * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nor[i * 3] = nx / nl; nor[i * 3 + 1] = ny / nl; nor[i * 3 + 2] = nz / nl;
    col[i * 4] = mc.colorArray[i * 3]; col[i * 4 + 1] = mc.colorArray[i * 3 + 1]; col[i * 4 + 2] = mc.colorArray[i * 3 + 2]; col[i * 4 + 3] = 1;
  }

  const doc = new Document();
  const buf = doc.createBuffer();
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(nor).setBuffer(buf))
    .setAttribute("COLOR_0", doc.createAccessor().setType("VEC4").setArray(col).setBuffer(buf))
    .setMaterial(doc.createMaterial(`${L.name}-mat`).setRoughnessFactor(0.55).setMetallicFactor(0));
  const mesh = doc.createMesh(L.name).addPrimitive(prim);
  const scene = doc.createScene("Scene");
  const meshNode = doc.createNode(`${L.name}-body`).setMesh(mesh);
  scene.addChild(meshNode);
  await MeshoptSimplifier.ready;
  await doc.transform(weld({ tolerance: 0.0002 }), simplify({ simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.0005 }), prune());

  // rangka
  const nodes = new Map<string, ReturnType<typeof doc.createNode>>();
  for (const b of BONES) {
    const par = b.parent ? B[b.parent] : ([0, 0, 0] as V3);
    const nd = doc.createNode(b.name).setTranslation([b.at[0] - par[0], b.at[1] - par[1], b.at[2] - par[2]]);
    nodes.set(b.name, nd);
    if (b.parent) nodes.get(b.parent)!.addChild(nd); else scene.addChild(nd);
  }
  const skin = doc.createSkin("rig").setSkeleton(nodes.get("hips")!);
  const ibm = new Float32Array(BONES.length * 16);
  BONES.forEach((b, i) => { skin.addJoint(nodes.get(b.name)!); ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.at[0], -b.at[1], -b.at[2], 1], i * 16); });
  skin.setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(ibm).setBuffer(buf));
  meshNode.setSkin(skin);

  // bobot: kedekatan ke permukaan tiap bagian pembentuk (bagian milik satu tulang)
  const p0 = mesh.listPrimitives()[0];
  const pa = p0.getAttribute("POSITION")!, cnt = pa.getCount();
  const J = new Uint16Array(cnt * 4), W = new Float32Array(cnt * 4), v: V3 = [0, 0, 0];
  // warna ulang per vertex dari bagian dengan permukaan terdekat (batas warna mulus, tidak bergerigi seperti palet voxel)
  const colA = p0.getAttribute("COLOR_0")!;
  for (let i = 0; i < cnt; i++) {
    pa.getElement(i, v);
    let best = 0, bd = Infinity;
    P.forEach((pr, j) => { const d = Math.abs(pr.d(v)) - (pr.color === L.hair || pr.color === L.cap ? 0.004 : 0); if (d < bd) { bd = d; best = j; } });
    colA.setElement(i, [cols[best].r, cols[best].g, cols[best].b, 1]);
  }
  const sigma = 0.018;
  for (let i = 0; i < cnt; i++) {
    pa.getElement(i, v);
    const acc = new Map<number, number>();
    for (const pr of P) {
      const d = Math.max(0, pr.d(v));
      const w = Math.exp(-d / sigma);
      if (w < 1e-3) continue;
      const bi = boneIndex(pr.bone);
      acc.set(bi, Math.max(acc.get(bi) ?? 0, w));
    }
    const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = top.reduce((a, [, w]) => a + w, 0) || 1;
    top.forEach(([bi, w], k) => { J[i * 4 + k] = bi; W[i * 4 + k] = w / s; });
    if (!top.length) { J[i * 4] = boneIndex("spine"); W[i * 4] = 1; }
  }
  p0.setAttribute("JOINTS_0", doc.createAccessor().setType("VEC4").setArray(J).setBuffer(buf));
  p0.setAttribute("WEIGHTS_0", doc.createAccessor().setType("VEC4").setArray(W).setBuffer(buf));
  await new NodeIO().write(out, doc);
  console.log(`${L.name}: ${n / 3 | 0} segitiga MC → ${cnt} vertex; ${out}`);
}

const LOOKS: Look[] = [
  { name: "patient", shirt: "#A8D2F7", pants: "#6F9FD8", skin: "#F2BE98", hair: "#3B2418", shoe: "#F4F1EC", longSleeve: true },
  { name: "nurse", shirt: "#3FB7A8", pants: "#2E9C8F", skin: "#D9A27C", hair: "#2A1C15", shoe: "#F7F7F7", cap: "#3FB7A8", longSleeve: false },
];
for (const L of LOOKS) await build(L, `public/models3d/${L.name}.glb`);
