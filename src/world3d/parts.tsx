import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ICON_FILLED, ICON_PATHS, type IconName } from "../ui/Icon";

/** Primitif 3D bergaya render film animasi (material lembut via `softify`): ruangan RS yang hidup. Satuan = meter. */

export const COL = {
  robotWhite: "#F4F7FA", robotDark: "#3B3E43", robotPanel: "#4A4D54", red: "#E23A4E", cyan: "#22D3EE", orange: "#F08A3C",
  skin: "#FFD3B0", skin2: "#C98E62", hair: "#3B2A20", hair2: "#1F1A17", gown: "#8EC5FF", scrub: "#2CC7B4", mask: "#CFEFFF", white: "#F8FAFC",
  floor: "#E6D6C4", wall: "#F8ECDF", wall2: "#F0DAC5", wood: "#C99A6B", blanket: "#7CB8F2", sheet: "#FFFFFF", metal: "#A7B4C2",
  pink: "#FF8FAB", green: "#5BC97A", yellow: "#FFD25E", navy: "#1B2433",
} as const;

type Part = [THREE.BufferGeometry, [number, number, number], [number, number, number]?];
/** Gabung beberapa benda statis bermaterial sama jadi SATU geometri (satu draw call; anggaran ≤150 per adegan). */
export function merge(parts: Part[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4(), e = new THREE.Euler();
  return mergeGeometries(parts.map(([g, p, r]) => {
    const c = (g.index ? g : g).clone();
    c.applyMatrix4(m.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(e.set(...(r ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1)));
    return c;
  }))!;
}

export function useRounded(w: number, h: number, d: number, r: number) {
  return useMemo(() => new RoundedBoxGeometry(w, h, d, 4, r), [w, h, d, r]);
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (!g) return null;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Tekstur gradien radial (glow lembut). null di lingkungan tanpa canvas (tes). */
export function useGlowTexture(color: string) {
  return useMemo(() => canvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, color); grd.addColorStop(0.35, color + "88"); grd.addColorStop(1, color + "00");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }), [color]);
}

/** Ikon garis (src/ui/Icon) digambar ke canvas dalam lencana bulat: pengganti emoji di adegan 3D. */
export function useIconTexture(name: IconName, color: string, bg = "#FFFFFF") {
  return useMemo(() => canvasTex(128, 128, (g) => {
    g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(24, 24); g.scale(80 / 24, 80 / 24);
    const p = new Path2D(ICON_PATHS[name]);
    if (ICON_FILLED.has(name)) { g.fillStyle = color; g.fill(p); }
    else { g.strokeStyle = color; g.lineWidth = 2.2; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(p); }
    g.restore();
  }), [name, color, bg]);
}

export function useTextTexture(text: string, color = "#E2E8F0") {
  return useMemo(() => canvasTex(128, 128, (g) => {
    g.fillStyle = color; g.font = "900 96px 'Atkinson Hyperlegible', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 64, 70);
  }), [text, color]);
}

/* ------------------------------------------------------------------ ruangan */

/** Ruang rawat yang "hidup": langit berawan bergerak di jendela, tirai bergoyang, jam berdetak, monitor EKG, bunga, debu cahaya. */
export function Room({ night }: { night: MutableRefObject<number> }) {
  const win = useRef<THREE.MeshBasicMaterial>(null);
  const curtains = useRef<THREE.Group>(null);
  const hourH = useRef<THREE.Mesh>(null), minH = useRef<THREE.Mesh>(null);
  const dust = useRef<THREE.Points>(null), dustMat = useRef<THREE.PointsMaterial>(null);
  const day = useMemo(() => new THREE.Color("#FFFFFF"), []), dark = useMemo(() => new THREE.Color("#33406A"), []);

  const sky = useMemo(() => canvasTex(512, 256, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, "#7CC4FF"); grd.addColorStop(1, "#D6F0FF");
    g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
    g.fillStyle = "#FFFFFF";
    for (const [x, y, s] of [[60, 70, 1], [220, 120, 1.3], [380, 60, 0.9], [470, 150, 1.1]] as const) {
      for (const [dx, dy, r] of [[0, 0, 22], [24, -10, 28], [52, 0, 22], [26, 8, 24]] as const) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); }
    }
    g.fillStyle = "#9ED39A"; g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= 512; x += 32) g.lineTo(x, 215 - Math.sin(x / 70) * 14); g.lineTo(512, 256); g.fill();
  }, true), []);
  const ecg = useMemo(() => canvasTex(256, 64, (g) => {
    g.fillStyle = "#06141A"; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = "#3BF0A0"; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x <= 256; x++) { const k = x % 64; const y = k === 30 ? 10 : k === 32 ? 54 : k === 34 ? 22 : k > 40 && k < 50 ? 30 - Math.sin(((k - 40) / 10) * Math.PI) * 6 : 32; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }, true), []);
  const frameArt = useMemo(() => canvasTex(128, 96, (g) => {
    g.fillStyle = "#FFE9B8"; g.fillRect(0, 0, 128, 96);
    g.fillStyle = "#FFB347"; g.beginPath(); g.arc(92, 30, 16, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#6CC48A"; g.beginPath(); g.moveTo(0, 96); g.lineTo(40, 40); g.lineTo(80, 96); g.fill();
    g.fillStyle = "#4FA873"; g.beginPath(); g.moveTo(40, 96); g.lineTo(90, 50); g.lineTo(128, 96); g.fill();
  }), []);

  const dustGeo = useMemo(() => {
    const n = 90, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = 0.6 + Math.random() * 2.6; p[i * 3 + 1] = 0.4 + Math.random() * 1.8; p[i * 3 + 2] = -1.4 + Math.random() * 1.6; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); return g;
  }, []);

  useFrame((st, dt) => {
    const t = st.clock.elapsedTime, n = night.current;
    if (win.current) win.current.color.lerpColors(day, dark, n);
    if (sky) sky.offset.x = (t * 0.004) % 1;
    if (ecg) ecg.offset.x = (t * 0.35) % 1;
    if (curtains.current) curtains.current.children.forEach((c, i) => { c.rotation.z = Math.sin(t * 0.9 + i * 1.3) * 0.02; });
    const now = new Date();
    if (minH.current) minH.current.rotation.z = -((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2;
    if (hourH.current) hourH.current.rotation.z = -(((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2;
    if (dust.current && dustMat.current) {
      const a = dust.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + dt * 0.03; if (y > 2.2) y = 0.4;
        a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.01);
      }
      a.needsUpdate = true;
      dustMat.current.opacity = 0.55 * (1 - n);
    }
  });

  const bedFrame = useRounded(2.1, 0.12, 1.0, 0.05);
  const mattress = useRounded(2.0, 0.18, 0.92, 0.08);
  const pillow = useRounded(0.36, 0.12, 0.62, 0.06);
  const blanket = useRounded(1.3, 0.07, 0.98, 0.035);
  const door = useRounded(0.95, 2.1, 0.06, 0.03);
  const cabinet = useRounded(0.5, 0.6, 0.45, 0.05);
  const monitor = useRounded(0.62, 0.42, 0.06, 0.04);
  const chairSeat = useRounded(0.46, 0.08, 0.46, 0.04);
  const chairBack = useRounded(0.46, 0.5, 0.07, 0.04);
  const pot = useMemo(() => new THREE.CylinderGeometry(0.17, 0.13, 0.3, 20), []);
  const M = useMemo(() => {
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const cyl = (r: number, h: number, s = 10) => new THREE.CylinderGeometry(r, r, h, s);
    const corners = [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]];
    return {
      winBars: merge([...[-0.75, 0, 0.75].map((x): Part => [box(0.06, 1.06, 0.05), [x, 0, 0.02]]), ...[-0.52, 0.52].map((y): Part => [box(1.6, 0.06, 0.05), [0, y, 0.02]])]),
      curtainA: merge([0, 2].map((i): Part => [box(0.08, 1.25, 0.03), [i * 0.075, -0.62, Math.sin(i * 1.7) * 0.02]])),
      curtainB: merge([1, 3].map((i): Part => [box(0.08, 1.25, 0.03), [i * 0.075, -0.62, Math.sin(i * 1.7) * 0.02]])),
      ticks: merge(Array.from({ length: 12 }, (_, i): Part => [new THREE.CircleGeometry(0.012, 8), [Math.sin((i / 12) * Math.PI * 2) * 0.18, Math.cos((i / 12) * Math.PI * 2) * 0.18, 0.03]])),
      bedLegs: merge(corners.map(([x, z]): Part => [cyl(0.03, 0.4), [x, 0.22, z]])),
      bedWheels: merge(corners.map(([x, z]): Part => [cyl(0.04, 0.04, 14), [x, 0.04, z], [Math.PI / 2, 0, 0]])),
      stems: merge([[0, 0], [0.06, 0.04], [-0.06, -0.03], [0.02, -0.06]].map(([x, z]): Part => [cyl(0.006, 0.16, 6), [-0.12 + x * 0.6, 0.8, z * 0.6]])),
      ivBase: merge([0, 1, 2, 3, 4].map((i): Part => [new THREE.SphereGeometry(0.03, 8, 6), [Math.cos(i * 1.256) * 0.18, 0.04, Math.sin(i * 1.256) * 0.18]])),
      chairLegs: merge([[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].map(([x, z]): Part => [cyl(0.02, 0.44, 8), [x, 0.22, z]])),
      leavesA: merge([[0, 0.55, 0, 0.22], [-0.12, 0.48, -0.03, 0.17]].map(([x, y, z, r]): Part => [new THREE.SphereGeometry(r, 14, 12), [x, y, z]])),
      leavesB: merge([[0.12, 0.45, 0.05, 0.16], [0.02, 0.75, 0.02, 0.15]].map(([x, y, z, r]): Part => [new THREE.SphereGeometry(r, 14, 12), [x, y, z]])),
    };
  }, []);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow userData={{ noOutline: true }}><planeGeometry args={[16, 10]} /><meshStandardMaterial color={COL.floor} roughness={0.85} /></mesh>
      {/* nat lantai + karpet bundar */}
      <gridHelper args={[16, 24, "#D9C5B0", "#D9C5B0"]} position-y={0.002} />
      <mesh rotation-x={-Math.PI / 2} position={[-0.9, 0.004, 0.55]} receiveShadow><circleGeometry args={[0.85, 40]} /><meshStandardMaterial color="#BFE3E8" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-0.9, 0.005, 0.55]}><ringGeometry args={[0.7, 0.76, 40]} /><meshStandardMaterial color="#8CCFD8" /></mesh>
      {/* dinding: atas krem, bawah lis + panel */}
      <mesh position={[0, 2, -1.6]} receiveShadow><planeGeometry args={[16, 4]} /><meshStandardMaterial color={COL.wall} roughness={0.95} /></mesh>
      <mesh position={[0, 0.45, -1.595]}><planeGeometry args={[16, 0.9]} /><meshStandardMaterial color={COL.wall2} /></mesh>
      <mesh position={[0, 0.92, -1.57]}><boxGeometry args={[16, 0.05, 0.05]} /><meshStandardMaterial color={COL.wood} /></mesh>
      <mesh position={[-5.5, 2, 0]} rotation-y={Math.PI / 2} receiveShadow><planeGeometry args={[10, 4]} /><meshStandardMaterial color={COL.wall2} /></mesh>

      {/* jendela + langit bergerak + tirai */}
      <group position={[1.9, 1.7, -1.58]}>
        <mesh><planeGeometry args={[1.5, 1.0]} /><meshBasicMaterial ref={win} map={sky ?? undefined} color="#FFFFFF" toneMapped={false} /></mesh>
        <mesh geometry={M.winBars}><meshStandardMaterial color={COL.white} /></mesh>
        <mesh position={[0, -0.58, 0.07]}><boxGeometry args={[1.7, 0.05, 0.16]} /><meshStandardMaterial color={COL.white} /></mesh>
        <mesh position={[0, 0.66, 0.1]}><cylinderGeometry args={[0.015, 0.015, 2.3, 8]} /><meshStandardMaterial color={COL.metal} /></mesh>
        <group ref={curtains}>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.95, 0.64, 0.1]} scale={[side, 1, 1]}>
              <mesh geometry={M.curtainA}><meshStandardMaterial color="#B5E0D5" side={THREE.DoubleSide} /></mesh>
              <mesh geometry={M.curtainB}><meshStandardMaterial color="#9FD3C7" side={THREE.DoubleSide} /></mesh>
            </group>
          ))}
        </group>
      </group>

      {/* pintu (asal robot dan perawat) + tanda kamar + sanitizer */}
      <group position={[-3.4, 1.05, -1.57]}>
        <mesh geometry={door}><meshStandardMaterial color="#8EC3D9" roughness={0.6} /></mesh>
        <mesh position={[0.32, 0, 0.05]}><boxGeometry args={[0.05, 0.24, 0.05]} /><meshStandardMaterial color={COL.metal} /></mesh>
        <mesh position={[0, 0.55, 0.035]}><planeGeometry args={[0.5, 0.5]} /><meshStandardMaterial color="#DDF2FB" /></mesh>
        <mesh position={[0, 1.22, 0.02]}><boxGeometry args={[0.5, 0.16, 0.03]} /><meshStandardMaterial color={COL.cyan} /></mesh>
      </group>
      <group position={[-2.55, 1.15, -1.55]}>
        <mesh><boxGeometry args={[0.14, 0.24, 0.08]} /><meshStandardMaterial color={COL.white} /></mesh>
        <mesh position={[0, 0.02, 0.045]}><boxGeometry args={[0.08, 0.08, 0.01]} /><meshStandardMaterial color={COL.green} /></mesh>
      </group>

      {/* jam dinding berdetak (waktu nyata) */}
      <group position={[-1.3, 2.35, -1.57]}>
        <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.24, 0.24, 0.05, 32]} /><meshStandardMaterial color={COL.white} /></mesh>
        <mesh position-z={0.026}><ringGeometry args={[0.21, 0.24, 32]} /><meshStandardMaterial color={COL.red} /></mesh>
        <mesh geometry={M.ticks}><meshBasicMaterial color={COL.navy} /></mesh>
        <mesh ref={hourH} position-z={0.035}><boxGeometry args={[0.02, 0.2, 0.01]} /><meshBasicMaterial color={COL.navy} /></mesh>
        <mesh ref={minH} position-z={0.04}><boxGeometry args={[0.014, 0.3, 0.01]} /><meshBasicMaterial color={COL.navy} /></mesh>
      </group>
      {/* lukisan */}
      <group position={[-0.2, 1.75, -1.57]}>
        <mesh><boxGeometry args={[0.7, 0.54, 0.04]} /><meshStandardMaterial color={COL.wood} /></mesh>
        <mesh position-z={0.022}><planeGeometry args={[0.6, 0.44]} /><meshBasicMaterial map={frameArt ?? undefined} color="#FFFFFF" /></mesh>
      </group>
      {/* monitor pasien dinding dengan EKG berjalan */}
      <group position={[3.25, 1.75, -1.55]}>
        <mesh geometry={monitor}><meshStandardMaterial color="#2E3A48" /></mesh>
        <mesh position-z={0.032}><planeGeometry args={[0.52, 0.28]} /><meshBasicMaterial map={ecg ?? undefined} color="#FFFFFF" toneMapped={false} /></mesh>
        <mesh position={[0.2, -0.17, 0.032]}><circleGeometry args={[0.02, 12]} /><meshBasicMaterial color="#3BF0A0" toneMapped={false} /></mesh>
      </group>

      {/* tempat tidur */}
      <group position={[1.95, 0, -0.35]}>
        <mesh geometry={M.bedLegs} castShadow><meshStandardMaterial color={COL.metal} /></mesh>
        <mesh geometry={M.bedWheels} castShadow><meshStandardMaterial color={COL.navy} /></mesh>
        <mesh geometry={bedFrame} position-y={0.42} castShadow receiveShadow><meshStandardMaterial color="#B9C7D4" /></mesh>
        <mesh geometry={mattress} position-y={0.55} castShadow receiveShadow><meshStandardMaterial color={COL.sheet} /></mesh>
        <mesh geometry={pillow} position={[0.78, 0.67, 0]} rotation-z={0.15} castShadow><meshStandardMaterial color={COL.white} /></mesh>
        <mesh geometry={blanket} position={[0.2, 0.66, 0]} castShadow><meshStandardMaterial color={COL.blanket} /></mesh>
        <mesh position={[0.2, 0.7, 0]} castShadow><boxGeometry args={[1.31, 0.01, 0.2]} /><meshStandardMaterial color="#B6D9FA" /></mesh>
        <mesh position={[1.07, 0.8, 0]} castShadow><boxGeometry args={[0.06, 0.66, 1.02]} /><meshStandardMaterial color={COL.wood} /></mesh>
        <mesh position={[-0.2, 0.68, -0.52]} castShadow><boxGeometry args={[0.9, 0.05, 0.04]} /><meshStandardMaterial color={COL.metal} /></mesh>
      </group>

      {/* nakas: vas bunga, teko air, gelas */}
      <group position={[3.35, 0, -1.15]}>
        <mesh geometry={cabinet} position-y={0.3} castShadow receiveShadow><meshStandardMaterial color={COL.wood} /></mesh>
        <mesh position={[0, 0.38, 0.226]}><boxGeometry args={[0.12, 0.03, 0.02]} /><meshStandardMaterial color={COL.navy} /></mesh>
        <mesh position={[-0.12, 0.7, 0]} castShadow><cylinderGeometry args={[0.06, 0.045, 0.2, 16]} /><meshStandardMaterial color="#8FD3F4" /></mesh>
        {[[0, 0.92, 0, COL.pink], [0.06, 0.88, 0.04, COL.yellow], [-0.06, 0.9, -0.03, "#FF7A7A"], [0.02, 0.86, -0.06, COL.pink]].map(([x, y, z, c], i) => (
          <mesh key={i} position={[-0.12 + (x as number), y as number, z as number]} castShadow><sphereGeometry args={[0.045, 12, 10]} /><meshStandardMaterial color={c as string} /></mesh>
        ))}
        <mesh geometry={M.stems}><meshStandardMaterial color={COL.green} /></mesh>
        <mesh position={[0.12, 0.7, 0.04]} castShadow><cylinderGeometry args={[0.06, 0.07, 0.2, 16]} /><meshStandardMaterial color={COL.white} /></mesh>
        <mesh position={[0.12, 0.8, 0.04]}><cylinderGeometry args={[0.062, 0.062, 0.02, 16]} /><meshStandardMaterial color={COL.cyan} /></mesh>
      </group>

      {/* tiang infus di sisi pasien */}
      <group position={[-0.75, 0, -1.3]}>
        <mesh position-y={0.95} castShadow><cylinderGeometry args={[0.016, 0.016, 1.9, 8]} /><meshStandardMaterial color={COL.metal} /></mesh>
        <mesh position={[0.1, 1.72, 0]} castShadow><boxGeometry args={[0.13, 0.22, 0.06]} /><meshStandardMaterial color="#CDEFFF" /></mesh>
        <mesh position={[0.1, 1.68, 0.031]}><boxGeometry args={[0.1, 0.1, 0.005]} /><meshStandardMaterial color="#7CC7F2" /></mesh>
        <mesh geometry={M.ivBase} castShadow><meshStandardMaterial color={COL.navy} /></mesh>
      </group>

      {/* kursi pengunjung + tanaman */}
      <group position={[-1.95, 0, -1.0]} rotation-y={0.4}>
        <mesh geometry={chairSeat} position-y={0.45} castShadow><meshStandardMaterial color={COL.orange} /></mesh>
        <mesh geometry={chairBack} position={[0, 0.72, -0.2]} castShadow><meshStandardMaterial color={COL.orange} /></mesh>
        <mesh geometry={M.chairLegs} castShadow><meshStandardMaterial color={COL.navy} /></mesh>
      </group>
      <group position={[-4.6, 0, -1.15]}>
        <mesh geometry={pot} position-y={0.15} castShadow><meshStandardMaterial color="#E58E5A" /></mesh>
        <mesh geometry={M.leavesA} castShadow><meshStandardMaterial color="#62C47F" /></mesh>
        <mesh geometry={M.leavesB} castShadow><meshStandardMaterial color="#4FB06D" /></mesh>
      </group>

      {/* debu berkilau di sinar matahari */}
      <points ref={dust} geometry={dustGeo}>
        <pointsMaterial ref={dustMat} color="#FFF6D6" size={0.025} transparent opacity={0.55} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  );
}
