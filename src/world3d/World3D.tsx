import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { easeInOutCubic, easeInOutSine, easeOutBack, lerp, seg } from "./anim";
import { COL, Room, useIconTexture, useTextTexture } from "./parts";
import { Character, newPose, type CharacterRig, type PersonPose } from "./Character";

const MODEL = `${import.meta.env.BASE_URL}models3d/`;
import { CUP_LOCAL, Robot, newRig, type RobotExpr, type RobotRig } from "./Robot";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { softify } from "./soft";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Satu dunia 3D persisten untuk alur tiba → jelaskan → putar → ambil → terima kasih.
 * Kanvas TIDAK di-mount ulang antar state: kamera, robot, dan cahaya berpindah mulus (tween ease-in-out) ke pose fase baru,
 * jadi tidak ada "potongan" kasar seperti adegan SVG terpisah.
 */
export type WorldPhase = "arrive" | "explain" | "done" | "call" | "rotate" | "pickup" | "thanks" | "notCollected";

type Key = "rx" | "yaw" | "cx" | "cy" | "cz" | "lx" | "ly" | "lz" | "night" | "nurseX" | "fov";
type Pose = Record<Key, number>;

const ROBOT_STOP = 0.2;
const TARGET: Record<WorldPhase, Pose> = {
  arrive:       { rx: ROBOT_STOP, yaw: -0.5,       cx: 0.5,  cy: 1.35, cz: 3.4, lx: 0.55, ly: 0.85, lz: -0.2, night: 0, nurseX: -5, fov: 40 },
  explain:      { rx: ROBOT_STOP, yaw: -0.6,       cx: -0.1, cy: 1.3,  cz: 2.5, lx: 0.45, ly: 0.95, lz: -0.1, night: 0, nurseX: -5, fov: 38 },
  done:         { rx: ROBOT_STOP, yaw: -0.6,       cx: 0.3,  cy: 1.3,  cz: 2.9, lx: 0.5,  ly: 0.9,  lz: -0.1, night: 0, nurseX: -5, fov: 40 },
  call:         { rx: ROBOT_STOP, yaw: -0.9,       cx: 0.55, cy: 1.3,  cz: 1.9, lx: 0.25, ly: 1.1,  lz: 0,    night: 0, nurseX: -5, fov: 36 },
  rotate:       { rx: ROBOT_STOP, yaw: Math.PI, cx: 0.3,  cy: 2.1,  cz: 2.9, lx: 0.3,  ly: 0.55, lz: -0.1, night: 0, nurseX: -5, fov: 40 },
  pickup:       { rx: 0.3,        yaw: Math.PI, cx: 1.25, cy: 1.35, cz: 2.4, lx: 0.75, ly: 0.9,  lz: -0.1, night: 0, nurseX: -5, fov: 38 },
  thanks:       { rx: 0.3,        yaw: Math.PI, cx: 0.6,  cy: 1.25, cz: 2.9, lx: 0.65, ly: 0.95, lz: -0.1, night: 0, nurseX: -5, fov: 40 },
  notCollected: { rx: 0.3,        yaw: Math.PI, cx: 0.3,  cy: 1.55, cz: 3.4, lx: 1.0, ly: 0.85, lz: -0.2, night: 1, nurseX: 0.7, fov: 42 },
};
const DUR: Partial<Record<Key, number>> = { rx: 1.6, yaw: 1.4, night: 2.2, nurseX: 4.2 };
const CAM_DUR = 2.6;
/** Putar badan (fase rotate): tunggu kalimat "Robot akan berputar..." selesai, lalu 180° pelan (puncak ±50°/dtk).
 *  Total 7,7 dtk < durasi fase ROTATING simulator (8,3 dtk). */
const ROT = { delay: 2.2, dur: 5.5 };
const EXPR: Record<WorldPhase, RobotExpr> = { arrive: "friendly", explain: "friendly", done: "happy", call: "call", rotate: "turning", pickup: "waiting", thanks: "happy", notCollected: "sad" };

/** Duduk di tepi kasur (pinggul setinggi kasur), menghadap robot/kamera. */
const SIT_POS = new THREE.Vector3(1.12, 0.22, -0.12);
const SIT_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.6, 0));
const DUR_NURSE = 4.2;
/** Berbaring miring menghadap kamera di kasur, kepala ke arah bantal (+x). */
const LIE_POS = new THREE.Vector3(1.38, 0.8, -0.32);
const LIE_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2));
const PATIENT_POS = LIE_POS;

/** Waktu tampilan kamar: "auto" mengikuti jam tablet (18.00–05.59 = malam). */
export type TimeOfDay = "auto" | "day" | "night";
export const isNightHour = (h: number) => h >= 18 || h < 6;
const resolveNight = (tod: TimeOfDay) => (tod === "night" ? 1 : tod === "day" ? 0 : isNightHour(new Date().getHours()) ? 1 : 0);

function Director({ phase, reduced, timeOfDay }: { phase: WorldPhase; reduced: boolean; timeOfDay: TimeOfDay }) {
  const { camera, clock, gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => { scene.environment = null; env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  const cam = camera as THREE.PerspectiveCamera;
  const robot = useRef<THREE.Group>(null);
  const patient = useRef<THREE.Group>(null);
  const rig = useRef<RobotRig>(newRig());
  const pPose = useRef<PersonPose>(newPose());
  const nPose = useRef<PersonPose>(newPose());
  const patientRig = useRef<CharacterRig | null>(null);
  const nurse = useRef<THREE.Group>(null);
  const night = useRef(0);
  const todCheck = useRef({ at: -99, tod: timeOfDay, v: resolveNight(timeOfDay) });
  const cur = useRef<Pose>({ ...TARGET.arrive, rx: reduced ? ROBOT_STOP : -3.8, night: resolveNight(timeOfDay), cx: -0.6, cy: 1.5, cz: 4.4, lx: -0.8, ly: 0.8, lz: -0.3 });
  const from = useRef<Pose>({ ...cur.current });
  const start = useRef(clock.elapsedTime);
  const motion = useRef({ prevX: cur.current.rx, vel: 0, lean: 0 });
  const rim = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null), sun = useRef<THREE.DirectionalLight>(null), lamp = useRef<THREE.PointLight>(null);
  const tmp = useMemo(() => ({ look: new THREE.Vector3(), cupW: new THREE.Vector3(), v: new THREE.Vector3() }), []);
  const world = useRef<THREE.Group>(null);
  const fx = useRef<{ hearts: THREE.Group | null; ring: THREE.Group | null; arrow: THREE.Group | null; zzz: THREE.Group | null; waves: THREE.Group | null; confetti: THREE.InstancedMesh | null; held: THREE.Group | null; waveBubble: THREE.Mesh | null; bell: THREE.Mesh | null; quilt: THREE.Mesh | null }>({ quilt: null,  hearts: null, ring: null, arrow: null, zzz: null, waves: null, confetti: null, held: null, waveBubble: null, bell: null });

  // fase berganti: rekam pose sekarang sebagai titik awal tween
  useEffect(() => {
    from.current = { ...cur.current };
    start.current = clock.elapsedTime;
    rig.current.expr = EXPR[phase];
    if (phase === "thanks") confettiReset();
    // gaya 3D lembut: material fisik halus (idempoten; mesh baru ikut terkena)
    const id = requestAnimationFrame(() => { if (world.current) softify(world.current); });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const confettiData = useMemo(() => Array.from({ length: 70 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: new THREE.Vector3() })), []);
  const confettiT = useRef(99);
  function confettiReset() {
    confettiT.current = 0;
    for (const c of confettiData) {
      c.p.set(0.55 + (Math.random() - 0.5) * 0.2, 1.3, (Math.random() - 0.5) * 0.2);
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 1.4;
      c.v.set(Math.cos(a) * sp * 0.7, 2.2 + Math.random() * 1.6, Math.sin(a) * sp * 0.7);
      c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.s.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
    }
  }
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // QA (dev saja): jumlah draw call & segitiga per bingkai untuk cek anggaran performa tablet
  useFrame(() => { if (import.meta.env.DEV) (window as unknown as { __r3fInfo?: unknown; __scene?: unknown }).__r3fInfo = { calls: gl.info.render.calls, tris: gl.info.render.triangles }; if (import.meta.env.DEV) (window as unknown as { __scene?: unknown }).__scene = { scene, camera: cam }; });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const t = reduced ? 99 : clock.elapsedTime - start.current;
    const T = TARGET[phase], c = cur.current, f = from.current;

    // ---------- tween semua kunci ke target fase
    (Object.keys(T) as Key[]).forEach((k) => {
      if (k === "night") return; // siang/malam diatur terpisah di bawah (bisa berubah tanpa ganti fase)
      const camKey = k === "cx" || k === "cy" || k === "cz" || k === "lx" || k === "ly" || k === "lz" || k === "fov";
      let d = camKey ? CAM_DUR : DUR[k] ?? 1.4, delay = 0;
      if (k === "rx" && phase === "arrive") { d = 3.6; delay = 0.3; }
      const rot = k === "yaw" && phase === "rotate";
      if (rot) { d = ROT.dur; delay = ROT.delay; }
      if (camKey && phase === "arrive") d = 4.2;
      c[k] = lerp(f[k], T[k], (rot ? easeInOutSine : easeInOutCubic)(seg(t, delay, delay + d)));
    });

    // ---------- kamera: dolly sinematik + "handheld" halus
    const sway = reduced ? 0 : 1;
    cam.position.set(c.cx + Math.sin(clock.elapsedTime * 0.31) * 0.05 * sway, c.cy + Math.sin(clock.elapsedTime * 0.23) * 0.025 * sway, c.cz);
    tmp.look.set(c.lx, c.ly, c.lz);
    cam.lookAt(tmp.look);
    if (Math.abs(cam.fov - c.fov) > 0.01) { cam.fov = c.fov; cam.updateProjectionMatrix(); }

    // ---------- robot: posisi, roda, condong saat akselerasi, angkat kecil saat berputar
    const r = rig.current, m = motion.current;
    const vel = (c.rx - m.prevX) / Math.max(dt, 1e-3);
    const acc = (vel - m.vel) / Math.max(dt, 1e-3);
    m.vel = vel; m.prevX = c.rx;
    m.lean = THREE.MathUtils.damp(m.lean, THREE.MathUtils.clamp(acc * 0.03, -0.09, 0.09), 6, dt);
    r.lean = reduced ? 0 : m.lean;
    r.wheel += (vel * dt) / 0.075;
    const spin = phase === "rotate" ? seg(t, ROT.delay, ROT.delay + ROT.dur) : 1;
    const lift = phase === "rotate" ? Math.sin(spin * Math.PI) * 0.03 : 0;
    // squash & stretch: mendarat saat berhenti (tiba), lompat gembira (terima kasih)
    let squash = 1, hop = 0;
    if (!reduced) {
      if (phase === "arrive") { const k = seg(t, 3.7, 4.5); squash = 1 - Math.sin(k * Math.PI) * 0.06 * (1 - k); }
      if (phase === "thanks" || phase === "done") { const k = (t % 1.6) / 1.6; const h = Math.max(0, Math.sin(k * Math.PI * 2)); hop = h * 0.05 * (t < 6 ? 1 : 0.4); squash = 1 + (h > 0 ? h * 0.04 : -0.05 * Math.max(0, -Math.sin(k * Math.PI * 2))); }
      if (phase === "explain") hop = Math.sin(t * 2.2) * 0.006;
    }
    r.squash = squash;
    if (robot.current) { robot.current.position.set(c.rx, lift + hop, 0); robot.current.rotation.y = c.yaw; }

    // ---------- pasien (karakter buatan sendiri, pose T + rangka): duduk di tepi kasur, berbaring saat tidur
    const p = pPose.current;
    p.lean = 0; p.headTilt = 0; p.nod = 0; p.handR = null; p.handL = null;
    p.joy = THREE.MathUtils.damp(p.joy, phase === "thanks" || phase === "done" || (phase === "arrive" && t > 2.6 && t < 8) ? 1 : 0, 6, dt);
    p.asleep = reduced ? (phase === "notCollected" ? 1 : 0) : THREE.MathUtils.damp(p.asleep, phase === "notCollected" ? 1 : 0, 1.6, dt);
    p.sit = 1;
    const waveL = (amp = 0.08) => new THREE.Vector3(0.3 + (reduced ? 0 : Math.sin(clock.elapsedTime * 9) * amp), 1.1, 0.14);
    if (phase === "arrive" && t > 2.6) { p.handL = waveL(); p.headTilt = Math.sin(t * 2.2) * 0.1; }
    if (phase === "explain" || phase === "call") { p.headTilt = 0.12; p.nod = Math.max(0, Math.sin(t * 1.3)) * 0.12; }
    if (phase === "rotate") p.headTilt = Math.sin(t * 1.2) * 0.1;
    if (patient.current) {
      const k = easeInOutCubic(p.asleep);
      patient.current.position.lerpVectors(SIT_POS, LIE_POS, k);
      patient.current.quaternion.slerpQuaternions(SIT_Q, LIE_Q, k);
    }
    if (fx.current.quilt) {
      const q = seg(p.asleep, 0.75, 1);
      fx.current.quilt.visible = q > 0.01;
      fx.current.quilt.scale.set(Math.max(0.001, easeOutBack(q, 1.2)), 1, 1);
    }
    // ambil obat (loop 5,6 dtk): tangan kanan meraih cangkir di tray, membawanya ke dada, lalu cangkir kembali di tray
    let cupScale = 1, inHand = false;
    const heldG = fx.current.held;
    if (phase === "pickup" && robot.current && patient.current) {
      const L = 5.6, k = reduced ? 3 : (t % L);
      tmp.cupW.copy(CUP_LOCAL); tmp.cupW.y += 0.05;
      robot.current.localToWorld(tmp.cupW);
      patient.current.worldToLocal(tmp.cupW);
      const reach = easeInOutCubic(seg(k, 0.5, 1.6)), bring = easeInOutCubic(seg(k, 1.9, 2.9)), drop = easeInOutCubic(seg(k, 4.4, 5.2));
      const chest = tmp.v.set(-0.05, 0.78, 0.24);
      const hand = new THREE.Vector3(-0.12, 0.56, 0.24).lerp(tmp.cupW, reach).lerp(chest, bring);
      if (drop > 0) hand.lerp(new THREE.Vector3(-0.12, 0.56, 0.24), drop);
      p.handR = hand;
      p.lean = reach * (1 - bring) * 0.3;
      p.nod = bring > 0.9 && k < 3.6 ? 0.12 : 0;
      inHand = k > 1.65 && k < 4.4;
      cupScale = k < 1.65 ? 1 : k < 4.4 ? 0 : easeOutBack(seg(k, 4.5, 5.1));
    }
    if (phase === "thanks") { p.handR = new THREE.Vector3(-0.05, 0.78, 0.24); p.handL = waveL(0.09); inHand = true; cupScale = 0; }
    if (phase === "notCollected") cupScale = 1;
    r.cup = cupScale;
    r.cupGlow = THREE.MathUtils.damp(r.cupGlow, phase === "pickup" || phase === "notCollected" ? 1 : 0, 3, dt);
    if (heldG) {
      heldG.visible = inHand;
      const hb = patientRig.current?.handR;
      if (inHand && hb && patient.current) {
        hb.localToWorld(tmp.cupW.set(-0.07, -0.01, 0.03));
        patient.current.worldToLocal(tmp.cupW);
        heldG.position.copy(tmp.cupW).add(new THREE.Vector3(0, -0.04, 0));
        heldG.rotation.set(0, 0, 0);
      }
    }
    // perawat berjalan masuk saat obat tidak diambil
    const n = nPose.current;
    if (nurse.current) {
      nurse.current.position.x = c.nurseX;
      nurse.current.visible = c.nurseX > -4.9;
      const walking = phase === "notCollected" && t < DUR_NURSE;
      n.sit = 0;
      n.walk = walking && !reduced ? clock.elapsedTime * 7 : NaN;
      n.handL = !walking && phase === "notCollected" ? new THREE.Vector3(0.28, 0.95, 0.3) : null;
      n.headTilt = !walking && phase === "notCollected" ? 0.12 : 0;
    }
    // gelembung ikon tangan melambai di atas kepala saat menyambut; lonceng perawat saat obat tidak diambil
    if (fx.current.waveBubble) {
      const on = phase === "arrive" && t > 2.6;
      const b = fx.current.waveBubble;
      b.visible = on;
      b.scale.setScalar(on ? 0.22 * easeOutBack(seg(t, 2.6, 3.1)) + 0.0001 : 0.0001);
      b.rotation.z = Math.sin(clock.elapsedTime * 9) * 0.35;
    }
    if (fx.current.bell) {
      const on = phase === "notCollected";
      fx.current.bell.visible = on;
      fx.current.bell.scale.setScalar(on ? 0.26 * (1 + Math.max(0, Math.sin(clock.elapsedTime * 5)) * 0.15) : 0.0001);
      fx.current.bell.rotation.z = Math.sin(clock.elapsedTime * 10) * 0.25;
    }

    // ---------- cahaya siang ↔ malam: fase "obat tidak diambil" selalu malam; selain itu ikut waktu tampilan.
    // Peralihan ±2,2 dtk (damp), jadi pergantian jam / pengaturan tidak memotong adegan.
    if (clock.elapsedTime - todCheck.current.at > 30 || todCheck.current.tod !== timeOfDay) todCheck.current = { at: clock.elapsedTime, tod: timeOfDay, v: resolveNight(timeOfDay) };
    const nightTarget = Math.max(T.night, todCheck.current.v);
    c.night = reduced ? nightTarget : THREE.MathUtils.damp(c.night, nightTarget, 2.1, dt);
    night.current = c.night;
    if (hemi.current) hemi.current.intensity = lerp(0.45, 0.18, c.night);
    if (sun.current) { sun.current.intensity = lerp(2.1, 0.35, c.night); sun.current.color.setRGB(lerp(1, 0.6, c.night), lerp(0.9, 0.7, c.night), lerp(0.8, 1, c.night)); }
    if (rim.current) rim.current.intensity = lerp(1.3, 0.8, c.night);
    scene.environmentIntensity = lerp(0.32, 0.1, c.night);
    if (lamp.current) lamp.current.intensity = lerp(0, 2.4, c.night);

    // ---------- efek
    const e = fx.current, el = clock.elapsedTime;
    if (e.ring) {
      const o = phase === "rotate" ? Math.sin(seg(t, ROT.delay - 0.4, ROT.delay + ROT.dur + 0.4) * Math.PI) : 0;
      e.ring.visible = o > 0.01; e.ring.position.x = c.rx; e.ring.rotation.y = -el * 1.4;
      e.ring.scale.setScalar(0.9 + o * 0.1);
      e.ring.children.forEach((ch) => { ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = o; });
    }
    if (e.arrow && robot.current) {
      const on = phase === "pickup" || phase === "notCollected";
      e.arrow.visible = on;
      tmp.v.copy(CUP_LOCAL); robot.current.localToWorld(tmp.v);
      e.arrow.position.set(tmp.v.x, tmp.v.y + 0.32 + (reduced ? 0 : Math.abs(Math.sin(el * 3)) * 0.06), tmp.v.z);
      e.arrow.rotation.y = el * 2;
      e.arrow.scale.setScalar(phase === "pickup" && (reduced ? 0 : t % 5.6) > 1.9 && (t % 5.6) < 4.4 ? 0.0001 : 1);
    }
    if (e.hearts) {
      e.hearts.visible = phase === "thanks" && !reduced;
      e.hearts.children.forEach((h, i) => {
        const k = ((el + i * 0.55) % 2.6) / 2.6;
        h.position.set(0.55 + Math.sin(k * 6 + i) * 0.08 + (i - 2) * 0.09, 1.25 + k * 0.7, 0.15);
        h.scale.setScalar(Math.sin(k * Math.PI) * 0.06 + 0.0001);
        h.rotation.z = Math.sin(k * 5 + i) * 0.3;
      });
    }
    if (e.zzz) {
      e.zzz.visible = phase === "notCollected";
      e.zzz.children.forEach((z, i) => {
        const k = reduced ? 0.5 : ((el * 0.5 + i / 3) % 1);
        z.position.set(PATIENT_POS.x + 0.1 + k * 0.25, 1.35 + k * 0.45, PATIENT_POS.z);
        const mat = (z as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(k * Math.PI) * c.night;
        z.scale.setScalar(0.08 + k * 0.1);
      });
    }
    if (e.waves && robot.current) {
      e.waves.visible = phase === "call" && !reduced;
      e.waves.position.set(c.rx + 0.2, 1.2, 0);
      e.waves.children.forEach((w, i) => {
        const k = ((el * 0.7 + i / 3) % 1);
        w.scale.setScalar(0.1 + k * 0.35);
        ((w as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8;
      });
    }
    if (e.confetti) {
      confettiT.current += dt;
      const ct = confettiT.current, alive = ct < 4 && !reduced;
      e.confetti.visible = alive;
      if (alive) {
        confettiData.forEach((cd, i) => {
          cd.v.y -= 4.2 * dt; cd.v.multiplyScalar(1 - 0.9 * dt);
          cd.p.addScaledVector(cd.v, dt);
          if (cd.p.y < 0.01) { cd.p.y = 0.01; cd.v.set(0, 0, 0); }
          cd.r.x += cd.s.x * dt; cd.r.y += cd.s.y * dt; cd.r.z += cd.s.z * dt;
          dummy.position.copy(cd.p); dummy.rotation.copy(cd.r);
          dummy.scale.setScalar(Math.min(1, ct * 6) * (1 - seg(ct, 3.2, 4)));
          dummy.updateMatrix();
          e.confetti!.setMatrixAt(i, dummy.matrix);
        });
        e.confetti.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const heart = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.6); s.bezierCurveTo(-1.4, 0.4, -0.6, 1.4, 0, 0.6); s.bezierCurveTo(0.6, 1.4, 1.4, 0.4, 0, -0.6);
    return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3, curveSegments: 16 });
  }, []);
  const zTex = useTextTexture("Z", "#E2E8F0");
  const waveTex = useIconTexture("hand", "#0E7490");
  const quiltGeo = useMemo(() => { const g = new RoundedBoxGeometry(0.95, 0.16, 0.9, 4, 0.07); g.translate(0.47, 0, 0); return g; }, []);
  const bellTex = useIconTexture("bell", "#B45309", "#FEF3C7");
  const confettiColors = useMemo(() => ["#22D3EE", "#F59E0B", "#EF4B5E", "#22C55E", "#A78BFA", "#F8FAFC"].map((c) => new THREE.Color(c)), []);

  return (
    <group ref={world}>
      {/* studio hangat: langit-tanah, cahaya utama dari jendela, rim dingin dari belakang (siluet lembut ala film animasi) */}
      <hemisphereLight ref={hemi} args={["#FFF3E6", "#B08268", 0.45]} />
      <directionalLight ref={sun} position={[3.5, 5, 3]} color="#FFE2C4" intensity={2.1} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.02}
        shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-2} shadow-radius={6} />
      <directionalLight ref={rim} position={[-2.5, 3, -3]} color="#BFE0FF" intensity={1.3} />
      <pointLight ref={lamp} position={[2.6, 1.8, 0.4]} color="#FFC58A" intensity={0} distance={5} decay={2} />
      <Room night={night} />
      <Robot ref={robot} rig={rig} reduced={reduced} />
      <group ref={patient}>
        <Suspense fallback={null}><Character url={`${MODEL}patient.glb`} pose={pPose} rig={patientRig} /></Suspense>
        {/* cangkir obat yang dipegang/terbang (ruang lokal pasien) */}
        <group ref={(g) => { fx.current.held = g; }} visible={false}>
          <mesh position-y={0.045} castShadow><cylinderGeometry args={[0.045, 0.038, 0.09, 20]} /><meshStandardMaterial color={COL.white} /></mesh>
          <mesh position-y={0.095}><cylinderGeometry args={[0.05, 0.05, 0.02, 20]} /><meshStandardMaterial color={COL.cyan} /></mesh>
        </group>
        {waveTex && <mesh ref={(m) => { fx.current.waveBubble = m; }} position={[0.42, 1.38, 0.1]} visible={false}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={waveTex} transparent depthWrite={false} /></mesh>}
      </group>
      <group position={[1.35, 0.75, -0.32]}>
        <mesh ref={(m) => { fx.current.quilt = m; }} geometry={quiltGeo} castShadow visible={false}><meshStandardMaterial color="#F6B7A8" /></mesh>
      </group>
      <group ref={nurse} position={[-5, 0, 0.62]} rotation-y={Math.PI / 2} scale={1.22} visible={false}>
        <Suspense fallback={null}><Character url={`${MODEL}nurse.glb`} pose={nPose} hair="#2A1C15" skin="#D9A27C" /></Suspense>
      </group>
      {bellTex && <mesh ref={(m) => { fx.current.bell = m; }} position={[2.95, 1.45, -0.25]} visible={false}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={bellTex} transparent depthWrite={false} /></mesh>}
      {/* cincin putar di lantai */}
      <group ref={(g) => { fx.current.ring = g; }} position-y={0.012}>
        {Array.from({ length: 18 }, (_, i) => {
          const a = (i / 18) * Math.PI * 2;
          return <mesh key={i} position={[Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55]} rotation={[-Math.PI / 2, 0, -a]}><planeGeometry args={[0.05, 0.12]} /><meshBasicMaterial color={COL.cyan} transparent opacity={0} toneMapped={false} depthWrite={false} /></mesh>;
        })}
      </group>
      {/* panah penunjuk cangkir */}
      <group ref={(g) => { fx.current.arrow = g; }} visible={false}>
        <mesh rotation-x={Math.PI}><coneGeometry args={[0.05, 0.1, 18]} /><meshStandardMaterial color={COL.cyan} emissive={COL.cyan} emissiveIntensity={0.8} /></mesh>
      </group>
      <group ref={(g) => { fx.current.hearts = g; }} visible={false}>
        {Array.from({ length: 5 }, (_, i) => <mesh key={i} geometry={heart}><meshStandardMaterial color="#EF4B5E" emissive="#EF4B5E" emissiveIntensity={0.35} roughness={0.4} /></mesh>)}
      </group>
      <group ref={(g) => { fx.current.zzz = g; }} visible={false}>
        {zTex && [0, 1, 2].map((i) => <mesh key={i}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={zTex} transparent opacity={0} depthWrite={false} /></mesh>)}
      </group>
      <group ref={(g) => { fx.current.waves = g; }} visible={false} rotation-y={Math.PI / 2}>
        {[0, 1, 2].map((i) => <mesh key={i}><ringGeometry args={[0.9, 1, 40]} /><meshBasicMaterial color={COL.cyan} transparent opacity={0} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} /></mesh>)}
      </group>
      <instancedMesh ref={(m) => {
        fx.current.confetti = m;
        if (m && !m.userData.colored) { for (let i = 0; i < 70; i++) m.setColorAt(i, confettiColors[i % confettiColors.length]); m.userData.colored = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      }} args={[undefined, undefined, 70]} visible={false} castShadow>
        <planeGeometry args={[0.05, 0.08]} /><meshStandardMaterial side={THREE.DoubleSide} roughness={0.5} />
      </instancedMesh>
    </group>
  );
}

export default function World3D({ phase, reduced = false, timeOfDay = "auto" }: { phase: WorldPhase; reduced?: boolean; timeOfDay?: TimeOfDay }) {
  return (
    <Canvas shadows="soft" dpr={[1, 1.6]} camera={{ fov: 40, near: 0.05, far: 40, position: [-0.6, 1.5, 4.4] }}
      gl={{ antialias: true, powerPreference: "high-performance" }} style={{ width: "100%", height: "100%", display: "block", borderRadius: "inherit" }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.92; }}>
      <color attach="background" args={["#0B0F14"]} />
      <Director phase={phase} reduced={reduced} timeOfDay={timeOfDay} />
    </Canvas>
  );
}
