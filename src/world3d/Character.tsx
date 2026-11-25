import { createPortal, useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Karakter buatan sendiri (scripts/character.ts → public/models3d/*.glb): satu kulit mulus, pose T, 17 tulang.
 * Komponen ini memasang wajah (mata berkelopak, alis, pipi, masker/mulut) di tulang kepala dan menggerakkan rangka:
 * IK dua tulang untuk lengan (raih, lambai, pangkuan), kaki duduk/jalan, kepala/punggung, lompat gembira.
 *
 * Model chibi baru (scripts/chibi/ → public/models3d/*.glb) sudah membawa wajah sendiri (eye_L/R, brow_*, blush_*, mouth, mask*)
 * sebagai anak tulang kepala. Untuk model itu `Face` di bawah dilewati; kedip/tidur/gembira menggerakkan node bawaan.
 */
export interface PersonPose {
  lean: number;
  headTilt: number;
  nod: number;
  asleep: number;
  joy: number;
  /** 0 = berdiri, 1 = duduk (paha ke depan, betis menggantung). */
  sit: number;
  /** Fase langkah (rad); NaN = diam. */
  walk: number;
  /** Target tangan di ruang lokal karakter (kaki di 0,0,0; depan +z; kanan karakter = -x). null = santai. */
  handR: THREE.Vector3 | null;
  handL: THREE.Vector3 | null;
}
export const newPose = (): PersonPose => ({ lean: 0, headTilt: 0, nod: 0, asleep: 0, joy: 0, sit: 0, walk: NaN, handR: null, handL: null });

export interface CharacterRig { root: THREE.Object3D; handR?: THREE.Bone; handL?: THREE.Bone }

const HEAD_LOCAL = new THREE.Vector3(0, 0.14, 0); // pusat kepala relatif tulang head
const HEAD_R = 0.18;

/** Tekstur iris (gradasi cokelat + pupil + dua kilau) — dibuat sekali, dipakai semua karakter. */
let irisTex: THREE.CanvasTexture | null | undefined;
function getIris() {
  if (irisTex !== undefined) return irisTex;
  if (typeof document === "undefined") return (irisTex = null);
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  if (!g) return (irisTex = null);
  const grd = g.createRadialGradient(64, 70, 6, 64, 64, 62);
  grd.addColorStop(0, "#9A6038"); grd.addColorStop(0.7, "#6B4026"); grd.addColorStop(1, "#3A2010");
  g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#120A06"; g.beginPath(); g.arc(64, 64, 32, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#FFFFFF"; g.beginPath(); g.arc(88, 40, 15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(46, 86, 6, 0, Math.PI * 2); g.fill();
  irisTex = new THREE.CanvasTexture(c); irisTex.colorSpace = THREE.SRGBColorSpace;
  return irisTex;
}

const EYE_Y = 0.012, EYE_Z = 0.142, EYE_X = 0.068;
/** Geometri wajah gabungan (sedikit draw call): bola mata, iris, kelopak (satu poros), alis, pipi, tali masker. */
function useFaceGeo() {
  return useMemo(() => {
    const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz)));
    const both = (mk: (s: number) => THREE.BufferGeometry) => mergeGeometries([mk(-1), mk(1)])!;
    return {
      sclera: both((s) => at(new THREE.SphereGeometry(0.046, 24, 18), s * EYE_X, 0, 0)),
      iris: both((s) => at(new THREE.CircleGeometry(0.029, 24), s * EYE_X, 0, 0.0466)),
      // kelopak kedua mata berputar pada sumbu x yang sama → satu mesh, satu poros
      lids: both((s) => at(new THREE.SphereGeometry(0.05, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), s * EYE_X, 0, 0)),
      brows: both((s) => at(new THREE.CapsuleGeometry(0.011, 0.045, 4, 8), s * 0.07, 0.083, 0.152, 0.35, Math.PI / 2 + s * 0.18)),
      cheeks: both((s) => at(new THREE.SphereGeometry(0.03, 12, 8), s * 0.1, -0.05, 0.15, 0, 0, 1, 0.6, 0.3)),
      loops: both((s) => { const g = new THREE.TorusGeometry(0.04, 0.004, 6, 20); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, s * 0.3, 0.2 * s))); return at(g, s * HEAD_R * 0.98, -0.03, -0.01); }),
      mask: new THREE.SphereGeometry(HEAD_R * 1.1, 48, 16, Math.PI / 2 - 1.05, 2.1, Math.PI * 0.52, Math.PI * 0.27),
    };
  }, []);
}

function Face({ mask, hair, skin, lidRef, mouthRef }: { mask: boolean; hair: string; skin: string; lidRef: MutableRefObject<THREE.Group | null>; mouthRef: MutableRefObject<THREE.Group | null> }) {
  const G = useFaceGeo();
  const iris = getIris();
  return (
    <group position={HEAD_LOCAL}>
      <group position={[0, EYE_Y, EYE_Z]}>
        <mesh geometry={G.sclera}><meshPhysicalMaterial color="#FFFFFF" roughness={0.12} clearcoat={1} /></mesh>
        <mesh geometry={G.iris}><meshPhysicalMaterial map={iris ?? undefined} color={iris ? "#FFFFFF" : "#6B4026"} roughness={0.15} clearcoat={1} /></mesh>
        <group ref={lidRef}>
          <mesh geometry={G.lids} rotation-x={-1.05}><meshPhysicalMaterial color={skin} roughness={0.5} sheen={0.8} sheenColor="#FF8C78" /></mesh>
        </group>
      </group>
      <mesh geometry={G.brows}><meshPhysicalMaterial color={hair} roughness={0.6} /></mesh>
      <mesh geometry={G.cheeks}><meshBasicMaterial color="#FF8F8F" transparent opacity={0.35} depthWrite={false} /></mesh>
      {mask ? (
        <group>
          <mesh geometry={G.mask} scale={[1.02, 1, 1.08]} castShadow><meshPhysicalMaterial color="#CFE8F7" roughness={0.85} sheen={0.7} sheenColor="#FFFFFF" side={THREE.DoubleSide} /></mesh>
          <mesh geometry={G.loops}><meshStandardMaterial color="#E8F4FB" /></mesh>
        </group>
      ) : (
        <group ref={mouthRef} position={[0, -0.09, 0.158]} rotation-x={-0.25}>
          <mesh rotation-z={Math.PI}><circleGeometry args={[0.036, 24, 0, Math.PI]} /><meshBasicMaterial color="#5B1F24" side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, -0.005, 0.001]}><boxGeometry args={[0.046, 0.011, 0.002]} /><meshBasicMaterial color="#FFFFFF" /></mesh>
        </group>
      )}
    </group>
  );
}

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _pole = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();

/** IK dua tulang (bahu–siku–pergelangan) di ruang tulang dada. `rest` = arah lengan pose T. */
function solveArm(upper: THREE.Bone, fore: THREE.Bone, chest: THREE.Bone, targetW: THREE.Vector3, rest: THREE.Vector3, k: number) {
  const L1 = fore.position.length(), L2 = 0.16 + 0.06;
  const t = chest.worldToLocal(_v.copy(targetW));
  const S = upper.position;
  _d.copy(t).sub(S);
  const dist = THREE.MathUtils.clamp(_d.length(), 0.05, (L1 + L2) * 0.999);
  _d.normalize();
  // siku condong ke bawah-belakang
  _pole.set(0, -1, -0.45).normalize();
  _pole.addScaledVector(_d, -_pole.dot(_d)).normalize();
  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const A = Math.acos(cosA);
  _e.copy(_d).multiplyScalar(Math.cos(A)).addScaledVector(_pole, Math.sin(A)).normalize(); // arah lengan atas
  _q.setFromUnitVectors(rest, _e);
  upper.quaternion.slerp(_q, k);
  // lengan bawah: dari siku ke target, dinyatakan di ruang lengan atas
  const elbow = _v.copy(S).addScaledVector(_e, L1);
  const fd = elbow.sub(t).negate().normalize();
  _qi.copy(upper.quaternion).invert();
  fd.applyQuaternion(_qi);
  _q.setFromUnitVectors(rest, fd);
  fore.quaternion.slerp(_q, k);
}

export function Character({ url, pose, mask = true, hair = "#3B2418", skin = "#F2BE98", rig }: {
  url: string; pose: MutableRefObject<PersonPose>; mask?: boolean; hair?: string; skin?: string; rig?: MutableRefObject<CharacterRig | null>;
}) {
  const gltf = useLoader(GLTFLoader, url);
  const scene = useMemo(() => cloneSkinned(gltf.scene), [gltf]);
  const inner = useRef<THREE.Group>(null);
  const lids = useRef<THREE.Group | null>(null), mouth = useRef<THREE.Group | null>(null);
  const bones = useMemo(() => {
    const g = (n: string) => scene.getObjectByName(n) as THREE.Bone;
    return {
      hips: g("hips"), spine: g("spine"), chest: g("chest"), neck: g("neck"), head: g("head"),
      uR: g("upperArm_R"), fR: g("foreArm_R"), hR: g("hand_R"), uL: g("upperArm_L"), fL: g("foreArm_L"), hL: g("hand_L"),
      tR: g("thigh_R"), sR: g("shin_R"), tL: g("thigh_L"), sL: g("shin_L"),
    };
  }, [scene]);
  useEffect(() => {
    const chibi = !!scene.getObjectByName("eye_L"); // model chibi membawa material & wajah sendiri
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return; // hanya kulit tubuh; wajah (anak tulang kepala) punya material sendiri
      if (chibi) { m.castShadow = !(m.material as THREE.MeshStandardMaterial).map; m.receiveShadow = true; m.frustumCulled = false; m.userData.keep = true; return; }
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      m.material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.7, sheenRoughness: 0.55, sheenColor: new THREE.Color("#FFD9CC"), clearcoat: 0.05 });
      m.userData.keep = true;
    });
    if (rig) rig.current = { root: scene, handR: bones.hR, handL: bones.hL };
  }, [scene, bones, rig]);
  // wajah bawaan GLB (model chibi): kalau ada eye_L, jangan pasang Face prosedural
  const built = useMemo(() => {
    const eyes = ["eye_L", "eye_R"].map((n) => scene.getObjectByName(n)).filter(Boolean) as THREE.Object3D[];
    const masks: THREE.Object3D[] = [];
    scene.traverse((o) => { if (o.name.startsWith("mask")) masks.push(o); });
    return { on: eyes.length > 0, eyes, masks, mouth: scene.getObjectByName("mouth") ?? null };
  }, [scene]);
  useEffect(() => {
    if (!built.on) return;
    // detail wajah kecil (decal, masker, tali) tidak perlu memancarkan bayangan: hemat draw call
    scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.castShadow = !!m.isSkinnedMesh && !(m.material as THREE.MeshStandardMaterial).map; m.receiveShadow = true; m.userData.keep = true; } });
    const masked = mask && built.masks.length > 0;
    built.masks.forEach((m) => { m.visible = mask; });
    if (built.mouth) built.mouth.visible = !masked;
  }, [scene, built, mask]);
  const blink = useRef({ next: 1.5 + Math.random() * 2, t: -1 });
  const hop = useRef(0);
  const restR = useMemo(() => new THREE.Vector3(-1, 0, 0), []), restL = useMemo(() => new THREE.Vector3(1, 0, 0), []);
  const tw = useMemo(() => new THREE.Vector3(), []);

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.05), p = pose.current, t = st.clock.elapsedTime, b = bones;
    if (!b.chest) return;
    const k = 1 - Math.exp(-10 * dt);
    // punggung & kepala
    b.spine.rotation.x = THREE.MathUtils.damp(b.spine.rotation.x, p.lean, 6, dt);
    b.chest.rotation.x = Math.sin(t * 1.7) * 0.015 * (1 + p.asleep);
    b.head.rotation.z = THREE.MathUtils.damp(b.head.rotation.z, p.headTilt, 6, dt);
    b.head.rotation.x = THREE.MathUtils.damp(b.head.rotation.x, p.nod - p.joy * 0.05, 6, dt);
    b.neck.rotation.y = Math.sin(t * 0.45) * 0.05 * (1 - p.asleep);
    // kaki: duduk / jalan / lurus
    const walk = Number.isNaN(p.walk) ? 0 : 1;
    for (const [th, sh, ph] of [[b.tR, b.sR, 0], [b.tL, b.sL, Math.PI]] as const) {
      const sw = walk ? Math.sin(p.walk + ph) : 0;
      th.rotation.x = THREE.MathUtils.damp(th.rotation.x, -Math.PI / 2 * p.sit * (1 - p.asleep) + sw * 0.45, 10, dt);
      sh.rotation.x = THREE.MathUtils.damp(sh.rotation.x, Math.PI / 2 * p.sit * (1 - p.asleep) + Math.max(0, -sw) * 0.6, 10, dt);
    }
    // lengan: target atau santai (di samping saat berdiri, di pangkuan saat duduk)
    const root = inner.current;
    if (root) {
      for (const [side, tgt, u, f, rest] of [[-1, p.handR, b.uR, b.fR, restR], [1, p.handL, b.uL, b.fL, restL]] as const) {
        if (tgt) tw.copy(tgt);
        else if (p.sit > 0.5) tw.set(side * 0.1, 0.56, 0.24);
        else { const sw = walk ? Math.sin(p.walk + (side < 0 ? Math.PI : 0)) * 0.12 : 0; tw.set(side * (built.on ? 0.25 : 0.2), 0.5, (built.on ? 0.05 : 0.03) + sw); }
        root.localToWorld(tw);
        solveArm(u, f, b.chest, tw, rest, k);
      }
    }
    // kedip / tidur / gembira
    const bl = blink.current;
    bl.next -= dt;
    if (bl.next <= 0 && bl.t < 0) { bl.t = 0; bl.next = 2 + Math.random() * 3.5; }
    if (bl.t >= 0) { bl.t += dt; if (bl.t > 0.15) bl.t = -1; }
    const close = Math.max(p.asleep, bl.t >= 0 ? 1 : 0, p.joy * 0.5);
    lids.current?.children.forEach((l) => { l.rotation.x = THREE.MathUtils.damp(l.rotation.x, -1.05 + close * 2.35, 26, dt); }); // satu mesh = kedua kelopak
    if (mouth.current) mouth.current.scale.y = THREE.MathUtils.damp(mouth.current.scale.y, 0.5 + p.joy * 0.7, 8, dt);
    if (built.on) {
      // mata bawaan: menyipit saat kedip/tidur, sedikit "senyum mata" saat gembira
      for (const e of built.eyes) e.scale.y = THREE.MathUtils.damp(e.scale.y, Math.max(0.08, 1 - close * 0.92), 26, dt);
      if (built.mouth) built.mouth.scale.set(1 + p.joy * 0.25, THREE.MathUtils.damp(built.mouth.scale.y, 1 + p.joy * 0.6, 8, dt), 1);
    }
    // lompat gembira (hanya saat berdiri)
    if (root) {
      hop.current += dt * (p.joy > 0.3 && p.sit < 0.5 ? 1 : 0);
      const ph = (hop.current % 1.1) / 1.1;
      const air = p.joy > 0.3 && p.sit < 0.5 ? Math.max(0, Math.sin(ph * Math.PI * 2)) : 0;
      root.position.y = THREE.MathUtils.damp(root.position.y, air * 0.07, 14, dt);
      const bounce = p.joy > 0.3 && p.sit >= 0.5 ? Math.abs(Math.sin(t * 5)) * 0.02 : 0; // duduk: memantul kecil di kasur
      root.position.y += bounce;
    }
  });

  return (
    <group ref={inner}>
      <primitive object={scene} />
      {/* wajah menempel di tulang kepala (ikut miring/angguk/rebah) */}
      {bones.head && !built.on && createPortal(<Face mask={mask} hair={hair} skin={skin} lidRef={lids} mouthRef={mouth} />, bones.head)}
    </group>
  );
}
