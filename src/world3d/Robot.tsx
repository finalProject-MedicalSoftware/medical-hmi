import { useFrame } from "@react-three/fiber";
import { forwardRef, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COL, useGlowTexture } from "./parts";

export type RobotExpr = "friendly" | "happy" | "sad" | "turning" | "waiting" | "call";

export interface RobotRig {
  expr: RobotExpr;
  /** Rotasi roda (rad) dan condong badan saat akselerasi (rad). */
  wheel: number;
  lean: number;
  /** Squash & stretch (1 = normal). */
  squash: number;
  /** Cangkir obat terlihat di rak atas (0..1 opacity, skala pop). */
  cup: number;
  cupGlow: number;
}
export const newRig = (): RobotRig => ({ expr: "friendly", wheel: 0, lean: 0, squash: 1, cup: 1, cupGlow: 0 });

/** Posisi cangkir di rak tray (ruang lokal robot). Robot menghadap +x; tray di belakang (-x). */
export const CUP_LOCAL = new THREE.Vector3(-0.17, 0.748, 0.07); // duduk tepat di rak atas (atas rak = 0.751)

/** Jejak badan (sumbu x = depan). Seperti NEVO asli: depan badan = depan base, ujung atap = belakang rak/bak = belakang base (lurus). */
const FRONT = 0.2, BACK = -0.36, INNER = 0.04; // INNER = dinding dalam kolom (sisi rak)
const BASE_CX = (FRONT + BACK) / 2, BASE_D = FRONT - BACK;
const TRAY_D = INNER - 0.03 - BACK - 0.005, TRAY_CX = BACK + 0.005 + TRAY_D / 2;
const EYE_CYAN = new THREE.Color("#E9FDFF"), EYE_BLUE = new THREE.Color("#8FB4FF");

/**
 * Robot NEVO 3D mengikuti foto produk (dashboard `public/images/nevo/*`): dasar gelap ber-LED cyan, cangkang putih bersiluet
 * melengkung, panel depan perisai gelap + aksen merah + LED biru + kamera 3 lensa, atap melengkung di atas 2 rak + bak botol,
 * kepala layar dengan bando merah dan "telinga" bercincin cyan.
 * Animasi wajah (kedip acak, ekspresi) di layar kepala; gerak badan dari `rig` yang diisi World.
 */
export const Robot = forwardRef<THREE.Group, { rig: MutableRefObject<RobotRig>; reduced?: boolean }>(function Robot({ rig, reduced }, ref) {
  const body = useRef<THREE.Group>(null);
  const wheels = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Mesh>(null), eyeR = useRef<THREE.Mesh>(null);
  const eyeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: EYE_CYAN.clone(), toneMapped: false }), []);
  const doctor = useRef<THREE.Group>(null), eyesG = useRef<THREE.Group>(null);
  const cup = useRef<THREE.Group>(null), glow = useRef<THREE.Mesh>(null), glowMat = useRef<THREE.MeshBasicMaterial>(null);
  const led = useRef<THREE.MeshBasicMaterial>(null);
  const blink = useRef({ next: 2, t: -1 });

  const geo = useMemo(() => buildNevo(), []);
  const eyeGeo = useMemo(() => new THREE.CapsuleGeometry(0.03, 0.05, 6, 16), []);
  const glowTex = useGlowTexture("#22D3EE");

  useFrame((st, dt) => {
    const r = rig.current, t = st.clock.elapsedTime;
    if (wheels.current) wheels.current.children.forEach((w) => { w.rotation.y = r.wheel; });
    if (body.current) {
      body.current.rotation.z = -r.lean;
      body.current.scale.set(1 / Math.sqrt(r.squash), r.squash, 1 / Math.sqrt(r.squash));
    }
    // kedip acak
    const b = blink.current;
    if (!reduced) {
      b.next -= dt;
      if (b.next <= 0 && b.t < 0) { b.t = 0; b.next = 2.2 + Math.random() * 3.2; }
      if (b.t >= 0) { b.t += dt; if (b.t > 0.16) b.t = -1; }
    }
    const lid = b.t >= 0 ? Math.max(0.08, Math.abs(1 - (b.t / 0.08))) : 1;
    const e = r.expr;
    const sy = (e === "happy" ? 0.42 : e === "sad" ? 0.7 : e === "waiting" ? 0.85 : 1) * lid;
    const look = e === "turning" ? Math.sin(t * 2.4) * 0.035 : e === "waiting" ? Math.sin(t * 0.8) * 0.015 : 0;
    const tilt = e === "sad" ? 0.35 : 0;
    const dy = e === "happy" ? 0.012 : e === "sad" ? -0.01 : Math.sin(t * 1.3) * 0.003;
    for (const [m, s] of [[eyeL.current, -1], [eyeR.current, 1]] as const) {
      if (!m) continue;
      m.scale.y = THREE.MathUtils.damp(m.scale.y, sy, 22, dt);
      m.position.x = THREE.MathUtils.damp(m.position.x, s * 0.062 + look, 10, dt);
      m.position.y = THREE.MathUtils.damp(m.position.y, dy, 10, dt);
      m.rotation.z = THREE.MathUtils.damp(m.rotation.z, -s * tilt, 10, dt);
    }
    eyeMat.color.lerp(e === "sad" ? EYE_BLUE : EYE_CYAN, 1 - Math.exp(-4 * dt));
    if (doctor.current && eyesG.current) {
      const call = e === "call" ? 1 : 0;
      doctor.current.scale.setScalar(THREE.MathUtils.damp(doctor.current.scale.x, call || 0.0001, 9, dt));
      eyesG.current.scale.setScalar(THREE.MathUtils.damp(eyesG.current.scale.x, 1 - call || 0.0001, 9, dt));
      doctor.current.visible = doctor.current.scale.x > 0.01; // tersembunyi = tidak digambar (hemat draw call)
      eyesG.current.visible = eyesG.current.scale.x > 0.01;
    }
    if (cup.current) {
      const s = Math.max(0.0001, r.cup);
      cup.current.scale.setScalar(s);
      cup.current.visible = r.cup > 0.01;
    }
    if (glow.current && glowMat.current) {
      const pulse = r.cupGlow * (0.55 + 0.45 * Math.sin(t * 4));
      glowMat.current.opacity = pulse;
      glow.current.scale.setScalar(0.35 + pulse * 0.12);
    }
    if (led.current) led.current.color.setHSL(0.52, 0.85, 0.55 + Math.sin(t * 2) * 0.08);
  });

  const white = <meshPhysicalMaterial color="#F5F7F9" roughness={0.3} clearcoat={0.7} clearcoatRoughness={0.25} />;
  const dark = <meshPhysicalMaterial color="#4E5258" roughness={0.45} clearcoat={0.3} />;
  const darker = <meshPhysicalMaterial color="#2E3136" roughness={0.5} />;
  const red = <meshPhysicalMaterial color="#C8202F" roughness={0.35} clearcoat={0.6} />;
  const glowBlue = <meshBasicMaterial color="#5CC2FF" toneMapped={false} />;
  return (
    <group ref={ref}>
      <mesh rotation-x={-Math.PI / 2} position={[BASE_CX, 0.003, 0]}><circleGeometry args={[0.4, 32]} /><meshBasicMaterial color="#000" transparent opacity={0.18} depthWrite={false} /></mesh>
      <group ref={wheels}>
        {[[-0.2, 0.18], [0.2, 0.18], [-0.2, -0.18], [0.2, -0.18]].map(([dx, z]) => [BASE_CX + dx * 0.95, z]).map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.035, z]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.035, 0.035, 0.04, 14]} /><meshStandardMaterial color="#1F2226" /></mesh>
        ))}
      </group>
      <group ref={body}>
        {/* dasar: badan gelap + tutup putih + LED cyan depan + kisi belakang */}
        <mesh geometry={geo.base} position={[BASE_CX, 0.09, 0]} castShadow>{darker}</mesh>
        <mesh geometry={geo.baseTop} position={[BASE_CX, 0.19, 0]} castShadow>{white}</mesh>
        <mesh geometry={geo.ledBar} position={[FRONT + 0.0005, 0.09, 0]}><meshBasicMaterial ref={led} color={COL.cyan} toneMapped={false} /></mesh>
        <mesh geometry={geo.vents}><meshStandardMaterial color="#F5F7F9" /></mesh>
        {/* badan depan bersiluet meruncing */}
        <mesh geometry={geo.slab} castShadow receiveShadow>{white}</mesh>
        <mesh geometry={geo.frame} castShadow>{white}</mesh>
        <mesh geometry={geo.panel} castShadow>{dark}</mesh>
        <mesh geometry={geo.redAccents}>{red}</mesh>
        <mesh geometry={geo.blueStrips}>{glowBlue}</mesh>
        <group position={[0.226, 0.84, 0]}>
          <mesh rotation-x={Math.PI / 2}><capsuleGeometry args={[0.024, 0.15, 8, 20]} /><meshPhysicalMaterial color="#0B0C0E" roughness={0.2} clearcoat={1} /></mesh>
          <mesh geometry={geo.lenses}><meshPhysicalMaterial color="#1B2230" roughness={0.1} clearcoat={1} /></mesh>
        </group>
        {/* atap sudah menyatu dengan badan (geo.slab); di bawahnya lapisan gelap + dinding dalam */}
        <mesh geometry={geo.hood}><meshStandardMaterial color="#3A3D42" roughness={0.55} side={THREE.DoubleSide} /></mesh>
        {/* sisi tray dibiarkan terbuka (tanpa penutup putih) agar rak dan bak botol terlihat */}
        {/* kilau biru lembut di bahu belakang (seperti foto) */}
        <mesh position={[-0.1, 0.99, 0]} rotation-z={-0.1}><boxGeometry args={[0.16, 0.006, 0.36]} />{glowBlue}</mesh>
        {/* rak atas & tengah + bak botol oranye */}
        <mesh geometry={geo.trays} position={[TRAY_CX, 0, 0.02]} castShadow receiveShadow>{dark}</mesh>
        <group position={[TRAY_CX, 0.215, 0.02]}>
          <mesh geometry={geo.binFloor} castShadow>{darker}</mesh>
          <mesh geometry={geo.binWalls} castShadow>{dark}</mesh>
          {/* 12 botol = satu draw call (instancing) */}
          <instancedMesh args={[undefined, undefined, 12]} ref={(m) => {
            if (!m || m.userData.placed) return;
            const o = new THREE.Object3D();
            for (let i = 0; i < 12; i++) { o.position.set(-0.11 + (i % 4) * 0.073, 0.075, -0.12 + Math.floor(i / 4) * 0.1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
            m.instanceMatrix.needsUpdate = true; m.userData.placed = true;
          }}>
            <capsuleGeometry args={[0.022, 0.07, 4, 10]} /><meshPhysicalMaterial color={COL.orange} roughness={0.3} clearcoat={0.6} />
          </instancedMesh>
        </group>
        <group ref={cup} position={CUP_LOCAL}>
          <mesh position-y={0.05} castShadow><cylinderGeometry args={[0.045, 0.038, 0.09, 20]} /><meshStandardMaterial color={COL.white} roughness={0.4} /></mesh>
          <mesh position-y={0.1}><cylinderGeometry args={[0.05, 0.05, 0.02, 20]} /><meshStandardMaterial color={COL.cyan} /></mesh>
        </group>
        {glowTex && <mesh ref={glow} position={[CUP_LOCAL.x, CUP_LOCAL.y + 0.06, CUP_LOCAL.z]}><planeGeometry args={[1, 1]} /><meshBasicMaterial ref={glowMat} map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>}
        {/* leher + kepala berlayar + bando merah + telinga bercincin cyan */}
        <mesh position-y={1.0} castShadow><cylinderGeometry args={[0.082, 0.085, 0.015, 24]} />{darker}</mesh>
        <mesh position-y={1.04} castShadow><cylinderGeometry args={[0.07, 0.075, 0.07, 24]} />{white}</mesh>
        <group position-y={1.2}>
          <mesh geometry={geo.head} castShadow>{white}</mesh>
          <mesh geometry={geo.screen} position-x={0.152}><meshPhysicalMaterial color="#050608" roughness={0.15} clearcoat={1} /></mesh>
          <mesh geometry={geo.band} castShadow>{red}</mesh>
          <mesh geometry={geo.earCups}>{darker}</mesh>
          <mesh geometry={geo.earRings}><meshBasicMaterial color="#59F0FF" toneMapped={false} /></mesh>
          <mesh geometry={geo.earDiscs}><meshStandardMaterial color="#3A3E44" roughness={0.35} /></mesh>
          <group position-x={0.167} rotation-y={Math.PI / 2}>
            <group ref={eyesG}>
              <mesh ref={eyeL} geometry={eyeGeo} material={eyeMat} position-x={-0.062} />
              <mesh ref={eyeR} geometry={eyeGeo} material={eyeMat} position-x={0.062} />
              <mesh geometry={geo.cheeks}><meshBasicMaterial color="#FF7FA8" transparent opacity={0.6} toneMapped={false} /></mesh>
              {glowTex && <mesh position-z={-0.001}><planeGeometry args={[0.3, 0.18]} /><meshBasicMaterial map={glowTex} transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>}
            </group>
            <group ref={doctor} scale={0.0001} visible={false}>
              <mesh><planeGeometry args={[0.26, 0.17]} /><meshBasicMaterial color="#0F3B46" toneMapped={false} /></mesh>
              <mesh position={[0, 0.01, 0.002]}><circleGeometry args={[0.035, 20]} /><meshBasicMaterial color="#E8B791" /></mesh>
              <mesh position={[0, -0.06, 0.002]}><circleGeometry args={[0.06, 20, 0, Math.PI]} /><meshBasicMaterial color={COL.white} /></mesh>
              <mesh position={[0.11, 0.065, 0.003]}><circleGeometry args={[0.008, 12]} /><meshBasicMaterial color="#EF4444" /></mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
});

/* ------------------------------------------------------------------ geometri NEVO */

function roundRect(w: number, h: number, r: number, cx = 0, cy = 0, topW = w): THREE.Shape {
  // persegi bulat; topW < w = meruncing ke atas (siluet perisai)
  const s = new THREE.Shape(), bw = w / 2, tw = topW / 2;
  s.moveTo(cx - bw + r, cy - h / 2);
  s.lineTo(cx + bw - r, cy - h / 2); s.quadraticCurveTo(cx + bw, cy - h / 2, cx + bw, cy - h / 2 + r);
  s.lineTo(cx + tw, cy + h / 2 - r); s.quadraticCurveTo(cx + tw, cy + h / 2, cx + tw - r, cy + h / 2);
  s.lineTo(cx - tw + r, cy + h / 2); s.quadraticCurveTo(cx - tw, cy + h / 2, cx - tw, cy + h / 2 - r);
  s.lineTo(cx - bw, cy - h / 2 + r); s.quadraticCurveTo(cx - bw, cy - h / 2, cx - bw + r, cy - h / 2);
  return s;
}
/** Ekstrusi bentuk (bidang lebar×tinggi) sepanjang +x (depan robot), mulai di x0. */
function slabX(shape: THREE.Shape, depth: number, x0: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 18 });
  g.rotateY(Math.PI / 2); // bentuk-x → -z (lebar), ekstrusi z → +x
  g.translate(x0, 0, 0);
  return g;
}
function buildNevo() {
  const base = new RoundedBoxGeometry(BASE_D, 0.15, 0.5, 8, 0.03);
  const baseTop = new RoundedBoxGeometry(BASE_D, 0.05, 0.5, 8, 0.02); // sama lebar dengan dasar gelap: sisi lurus, tanpa bibir
  const ledShape = roundRect(0.24, 0.05, 0.022);
  ledShape.holes.push(roundRect(0.222, 0.032, 0.014));
  const ledBar = slabX(ledShape, 0.004, 0, 0.001);
    // badan = SATU cangkang putih berprofil "C" (dilihat dari samping): kolom depan naik lalu melengkung ke belakang
  // menjadi atap di atas rak, seperti NEVO asli. Satu ekstrusi = tanpa sambungan/lekukan antara badan dan atap.
  const cs = new THREE.Shape();
  // kolom ramping (x INNER..0,175) + atap yang ujungnya tepat di atas tepi belakang rak/base (BACK)
  const L = BACK + 0.025; // ujung bentuk; bevel 0,025 → tepi luar = BACK
  cs.moveTo(0.175, 0.2);
  cs.lineTo(0.175, 0.9); cs.quadraticCurveTo(0.175, 0.995, 0.09, 0.995);            // bahu depan membulat
  cs.lineTo(0, 0.995);
  cs.bezierCurveTo(-0.12, 0.995, L + 0.06, 0.988, L + 0.005, 0.935);                   // punggung atap melengkung turun ke belakang
  cs.quadraticCurveTo(L - 0.015, 0.915, L + 0.01, 0.9);                                // bibir ujung atap membulat
  cs.bezierCurveTo(L + 0.07, 0.93, -0.1, 0.958, -0.04, 0.958);                         // sisi bawah atap naik: ruang bebas di atas cangkir
  cs.quadraticCurveTo(INNER, 0.958, INNER, 0.85);                                      // lengkung besar ke dinding dalam
  cs.lineTo(INNER, 0.2); cs.lineTo(0.175, 0.2);
  const slab = new THREE.ExtrudeGeometry(cs, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 6, curveSegments: 24 });
  slab.translate(0, 0, -0.2);
  const frameShape = roundRect(0.33, 0.68, 0.06, 0, 0.6, 0.29);
  frameShape.holes.push(roundRect(0.3, 0.65, 0.045, 0, 0.6, 0.26));
  const frame = slabX(frameShape, 0.008, 0.2, 0.003);
  const panel = slabX(roundRect(0.3, 0.65, 0.045, 0, 0.6, 0.26), 0.006, 0.2, 0.002);
  // aksen merah mengikuti sudut atas panel
  const red = (s: number) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.212, 0.995, s * 0.07), new THREE.Vector3(0.212, 0.975, s * 0.135), new THREE.Vector3(0.212, 0.93, s * 0.158),
      new THREE.Vector3(0.212, 0.84, s * 0.162), new THREE.Vector3(0.212, 0.8, s * 0.16),
    ], false, "catmullrom", 0.4), 48, 0.011, 10, false);
    g.scale(0.4, 1, 1); g.translate(0.13, 0, 0); // pipih menempel di cangkang depan
    return g;
  };
  // lapisan gelap mengikuti sisi bawah atap + dinding dalam (seperti foto belakang NEVO: dalam abu gelap, luar putih)
  const under = new THREE.Path();
  under.moveTo(L + 0.01, 0.9);
  under.bezierCurveTo(L + 0.07, 0.93, -0.1, 0.958, -0.04, 0.958);
  under.quadraticCurveTo(INNER, 0.958, INNER, 0.85);
  under.lineTo(INNER, 0.22);
  const up = under.getPoints(40);
  const off = (k: number) => up.map((p, i) => {
    const a = up[Math.max(0, i - 1)], b = up[Math.min(up.length - 1, i + 1)];
    const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
    return new THREE.Vector2(p.x + (ty / l) * k, p.y - (tx / l) * k); // normal ke luar cangkang (bawah/belakang)
  });
  const linerOut = off(0.027), linerIn = off(0.017);
  const linerShape = new THREE.Shape([...linerOut, ...linerIn.reverse()]);
  const hood = new THREE.ExtrudeGeometry(linerShape, { depth: 0.42, bevelEnabled: false });
  hood.translate(0, 0, -0.21);
  const innerWall = new RoundedBoxGeometry(0.02, 0.66, 0.42, 3, 0.008);
  const tray = new RoundedBoxGeometry(TRAY_D, 0.022, 0.4, 3, 0.01);
  const binFloor = new RoundedBoxGeometry(TRAY_D, 0.02, 0.4, 3, 0.008);
  const binWalls = [
    { g: new RoundedBoxGeometry(TRAY_D, 0.16, 0.015, 3, 0.006), p: [0, 0.08, 0.195] as [number, number, number] },
    { g: new RoundedBoxGeometry(TRAY_D, 0.16, 0.015, 3, 0.006), p: [0, 0.08, -0.195] as [number, number, number] },
    { g: new RoundedBoxGeometry(0.015, 0.16, 0.4, 3, 0.006), p: [-TRAY_D / 2 + 0.0075, 0.08, 0] as [number, number, number] },
  ];
  const head = new RoundedBoxGeometry(0.3, 0.28, 0.42, 10, 0.055);
  const screen = slabX(roundRect(0.32, 0.2, 0.03), 0.006, 0, 0.003);
  screen.translate(0, 0, 0);
  // bando merah: tali pipih berbentuk lengkung U terbalik dari telinga ke telinga (seperti headphone)
  const arch = (hw: number, top: number, bot: number, r: number) => {
    const p = new THREE.Shape();
    p.moveTo(-hw, bot); p.lineTo(-hw, top - r); p.quadraticCurveTo(-hw, top, -hw + r, top);
    p.lineTo(hw - r, top); p.quadraticCurveTo(hw, top, hw, top - r); p.lineTo(hw, bot);
    return p;
  };
  const bandShape = arch(0.236, 0.188, -0.01, 0.085);
  const inner = arch(0.222, 0.174, -0.01, 0.075).getPoints(24).reverse();
  bandShape.lineTo(inner[0].x, inner[0].y);
  inner.forEach((v) => bandShape.lineTo(v.x, v.y));
  bandShape.closePath();
  const band = new THREE.ExtrudeGeometry(bandShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 3, curveSegments: 24 });
  band.translate(0, 0, -0.035);
  band.rotateY(Math.PI / 2); // lebar tali di sumbu x, lengkung di bidang y-z
  band.translate(-0.03, 0, 0);
  // ---- gabungan (satu draw call per kelompok bermaterial sama; anggaran ≤150 per adegan)
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, sx = 1) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, 1, 1)));
  const mg = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  return {
    base, baseTop, ledBar, slab, panel, frame, hood, innerWall, binFloor, head, screen, band,
    redAccents: mg([red(-1), red(1)]),
    blueStrips: mg([-1, 1].map((s) => at(new THREE.BoxGeometry(0.008, 0.4, 0.011), 0.222, 0.6, s * 0.205))),
    vents: mg([0.07, 0.1, 0.13].map((y) => at(new THREE.BoxGeometry(0.01, 0.008, 0.26), BACK - 0.003, y - 0.01, 0))),
    lenses: mg([-0.066, -0.022, 0.022, 0.066].map((z) => at(new THREE.SphereGeometry(0.012, 16, 12), 0.019, 0, z, 0, 0.45))),
    trays: mg([0.74, 0.54].map((y) => at(tray.clone(), 0, y, 0))),
    binWalls: mg(binWalls.map((w) => at(w.g, ...w.p))),
    earCups: mg([-1, 1].map((s) => at(new THREE.CylinderGeometry(0.064, 0.064, 0.03, 40), 0, -0.005, s * 0.212, Math.PI / 2))),
    earRings: mg([-1, 1].map((s) => at(new THREE.TorusGeometry(0.044, 0.009, 14, 40), 0, -0.005, s * 0.229))),
    earDiscs: mg([-1, 1].map((s) => { const g = new THREE.CircleGeometry(0.035, 32); if (s < 0) g.rotateY(Math.PI); return at(g, 0, -0.005, s * 0.2285); })),
    cheeks: mg([-1, 1].map((k) => { const g = new THREE.CircleGeometry(0.02, 16); g.scale(1, 0.55, 1); return at(g, k * 0.105, -0.05, 0.001); })),
  };
}
