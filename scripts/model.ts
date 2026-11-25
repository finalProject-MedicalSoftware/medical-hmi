/**
 * Siapkan karakter .glb statis (hasil AI, tanpa rangka) agar ringan & bisa digerakkan di HMI:
 *   1) las + sederhanakan mesh (meshoptimizer), 2) kecilkan tekstur (macOS `sips`),
 *   3) rangka humanoid otomatis + bobot kulit dari jarak ke tulang (rambut dikunci ke kepala/dada).
 * Pakai: npm run model -- <masukan.glb> <keluaran.glb> [rasio=0.18]
 * Posisi sendi di bawah = hasil pengukuran mesh referensi (assett-src/reference.glb); model lain perlu sendi sendiri.
 */
import { Document, NodeIO, type Node as GNode, type Texture } from "@gltf-transform/core";
import { dedup, prune, simplify, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type V3 = [number, number, number];
const CX = 0.145; // tengah badan (x)

/** Tulang: nama, induk, sendi awal, ujung, radius pengaruh. Urutan = indeks joint. */
const BONES: { name: string; parent: string | null; a: V3; b: V3; r: number; limb?: "arm" | "leg" }[] = [
  { name: "hips", parent: null, a: [CX, -0.42, 0], b: [CX, -0.22, 0], r: 0.26 },
  { name: "spine", parent: "hips", a: [CX, -0.22, 0], b: [CX, 0.02, 0], r: 0.26 },
  { name: "chest", parent: "spine", a: [CX, 0.02, 0], b: [CX, 0.24, 0], r: 0.26 },
  { name: "neck", parent: "chest", a: [CX, 0.24, 0], b: [CX, 0.3, 0], r: 0.12 },
  { name: "head", parent: "neck", a: [CX, 0.3, 0], b: [CX, 0.95, 0], r: 0.5 },
  { name: "upperArm_R", parent: "chest", a: [-0.07, 0.23, 0], b: [-0.13, 0.0, 0], r: 0.08, limb: "arm" },
  { name: "foreArm_R", parent: "upperArm_R", a: [-0.13, 0.0, 0], b: [-0.17, -0.2, 0.02], r: 0.075, limb: "arm" },
  { name: "hand_R", parent: "foreArm_R", a: [-0.17, -0.2, 0.02], b: [-0.18, -0.33, 0.02], r: 0.075, limb: "arm" },
  { name: "upperArm_L", parent: "chest", a: [0.34, 0.23, 0], b: [0.38, 0.0, 0], r: 0.08, limb: "arm" },
  { name: "foreArm_L", parent: "upperArm_L", a: [0.38, 0.0, 0], b: [0.36, -0.17, 0.02], r: 0.075, limb: "arm" },
  { name: "hand_L", parent: "foreArm_L", a: [0.36, -0.17, 0.02], b: [0.36, -0.28, 0.02], r: 0.075, limb: "arm" },
  { name: "thigh_R", parent: "hips", a: [-0.02, -0.42, 0], b: [-0.02, -0.67, 0], r: 0.16, limb: "leg" },
  { name: "shin_R", parent: "thigh_R", a: [-0.02, -0.67, 0], b: [-0.02, -0.86, 0], r: 0.15, limb: "leg" },
  { name: "foot_R", parent: "shin_R", a: [-0.02, -0.86, 0], b: [-0.02, -0.95, 0.12], r: 0.15, limb: "leg" },
  { name: "thigh_L", parent: "hips", a: [0.3, -0.42, 0], b: [0.3, -0.67, 0], r: 0.16, limb: "leg" },
  { name: "shin_L", parent: "thigh_L", a: [0.3, -0.67, 0], b: [0.3, -0.86, 0], r: 0.15, limb: "leg" },
  { name: "foot_L", parent: "shin_L", a: [0.3, -0.86, 0], b: [0.3, -0.95, 0.12], r: 0.15, limb: "leg" },
];

function segDist(p: V3, a: V3, b: V3): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}

/** Rambut: di belakang badan, atau di samping jauh dari lengan, di atas pinggang → bukan lengan/kaki. */
function isHair(p: V3): boolean {
  if (p[1] < -0.3) return false;
  if (p[2] < -0.1) return true;
  if (p[0] < -0.22 || p[0] > 0.47) return true;
  return false;
}

function weightsFor(p: V3): [number[], number[]] {
  const ws = BONES.map((bn, i) => {
    if (isHair(p) && bn.limb) return [i, 0];
    const d = segDist(p, bn.a, bn.b);
    const k = Math.max(0, 1 - d / bn.r);
    return [i, k * k * (bn.limb ? 1.6 : 1)]; // tungkai sedikit diutamakan agar kulit lengan/kaki tidak ketinggalan
  }).filter(([, w]) => w > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4);
  if (!ws.length) {
    // jauh dari semua tulang (ujung rambut / topi): ikut kepala bila tinggi, dada bila rendah
    return p[1] > 0.1 ? [[4, 0, 0, 0], [1, 0, 0, 0]] : [[2, 0, 0, 0], [1, 0, 0, 0]];
  }
  const s = ws.reduce((a, [, w]) => a + w, 0);
  const j = [0, 0, 0, 0], w = [0, 0, 0, 0];
  ws.forEach(([i, ww], k) => { j[k] = i; w[k] = ww / s; });
  return [j, w];
}

async function shrinkTexture(tex: Texture | null, size: number, tmp: string, jpeg = true) {
  if (!tex) return;
  const img = tex.getImage();
  if (!img) return;
  const ext = tex.getMimeType() === "image/png" ? "png" : "jpg";
  const inp = join(tmp, `t-${size}-${Math.random().toString(36).slice(2)}.${ext}`), out = inp.replace(/\.\w+$/, jpeg ? "-o.jpg" : "-o.png");
  writeFileSync(inp, img);
  execFileSync("sips", ["-Z", String(size), ...(jpeg ? ["-s", "format", "jpeg", "-s", "formatOptions", "82"] : []), inp, "--out", out], { stdio: "ignore" });
  tex.setImage(readFileSync(out)).setMimeType(jpeg ? "image/jpeg" : "image/png");
}

async function main() {
  const [src, dst, ratioArg] = process.argv.slice(2);
  if (!src || !dst) { console.error("pakai: npm run model -- <masukan.glb> <keluaran.glb> [rasio=0.18]"); process.exit(1); }
  await MeshoptSimplifier.ready;
  const io = new NodeIO();
  const doc: Document = await io.read(src);
  const before = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + (p.getAttribute("POSITION")?.getCount() ?? 0), 0);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratioArg ?? 0.18), error: 0.0015 }), dedup(), prune());

  const tmp = mkdtempSync(join(tmpdir(), "model-"));
  try {
    for (const mat of doc.getRoot().listMaterials()) {
      await shrinkTexture(mat.getBaseColorTexture(), 1024, tmp);
      await shrinkTexture(mat.getNormalTexture(), 1024, tmp);
      await shrinkTexture(mat.getMetallicRoughnessTexture(), 512, tmp);
      // tekstur emisif + faktor 1 membuat model "bercahaya" (pencahayaan terpanggang AI): matikan
      mat.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }

  // ---- rangka
  const buffer = doc.getRoot().listBuffers()[0];
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const nodes = new Map<string, GNode>();
  for (const bn of BONES) {
    const parent = bn.parent ? BONES.find((x) => x.name === bn.parent)! : null;
    const t: V3 = parent ? [bn.a[0] - parent.a[0], bn.a[1] - parent.a[1], bn.a[2] - parent.a[2]] : bn.a;
    const n = doc.createNode(bn.name).setTranslation(t);
    nodes.set(bn.name, n);
    if (bn.parent) nodes.get(bn.parent)!.addChild(n); else scene.addChild(n);
  }
  const skin = doc.createSkin("rig");
  const ibm = new Float32Array(BONES.length * 16);
  BONES.forEach((bn, i) => {
    skin.addJoint(nodes.get(bn.name)!);
    ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -bn.a[0], -bn.a[1], -bn.a[2], 1], i * 16);
  });
  skin.setSkeleton(nodes.get("hips")!);
  skin.setInverseBindMatrices(doc.createAccessor("ibm").setType("MAT4").setArray(ibm).setBuffer(buffer));

  let after = 0;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    node.setSkin(skin);
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION")!;
      const n = pos.getCount();
      after += n;
      const J = new Uint16Array(n * 4), W = new Float32Array(n * 4), p: V3 = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        pos.getElement(i, p);
        const [j, w] = weightsFor(p);
        J.set(j, i * 4); W.set(w, i * 4);
      }
      prim.setAttribute("JOINTS_0", doc.createAccessor().setType("VEC4").setArray(J).setBuffer(buffer));
      prim.setAttribute("WEIGHTS_0", doc.createAccessor().setType("VEC4").setArray(W).setBuffer(buffer));
    }
  }
  await io.write(dst, doc);
  const kb = Math.round(readFileSync(dst).length / 1024);
  console.log(`vertex ${before} → ${after}; ${BONES.length} tulang; ${dst} ${kb} KB`);
}

void main();
