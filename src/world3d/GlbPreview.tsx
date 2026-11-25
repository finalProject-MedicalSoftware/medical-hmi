import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** QA: tampilkan satu .glb (dibingkai otomatis, berputar pelan). ?view=glb&src=/assett-src/x.glb&yaw=0 */
function Model({ src, spin }: { src: string; spin: boolean }) {
  const g = useRef<THREE.Group>(null);
  const { camera, gl, scene } = useThree();
  const obj = useMemo(() => new THREE.Group(), []);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    new GLTFLoader().load(src, (gltf) => {
      const box = new THREE.Box3().setFromObject(gltf.scene), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      gltf.scene.position.sub(c);
      obj.add(gltf.scene);
      const d = Math.max(size.x, size.y, size.z) * 1.6;
      camera.position.set(0, size.y * 0.05, d); camera.lookAt(0, 0, 0);
      (window as unknown as { __glb: unknown }).__glb = { size: size.toArray() };
      // uji rangka: &pose=wave|sit (memutar tulang langsung)
      const pose = new URLSearchParams(location.search).get("pose");
      const bone = (n: string) => gltf.scene.getObjectByName(n);
      if (pose === "wave") { const ua = bone("upperArm_R"), fa = bone("foreArm_R"); if (ua) ua.rotation.z = -2.4; if (fa) fa.rotation.z = -0.6; }
      if (pose === "nod") { const h = bone("head"), sp = bone("spine"); if (h) { h.rotation.z = 0.3; h.rotation.x = 0.2; } if (sp) sp.rotation.x = 0.25; }
      if (pose === "sit") for (const s of ["R", "L"]) { const t = bone(`thigh_${s}`), sh = bone(`shin_${s}`); if (t) t.rotation.x = -1.5; if (sh) sh.rotation.x = 1.5; }
    });
  }, [src, gl, scene, camera, obj]);
  useFrame((_, dt) => { if (spin && g.current) g.current.rotation.y += dt * 0.5; });
  return <group ref={g} rotation-y={Number(new URLSearchParams(location.search).get("yaw") ?? 0)}><primitive object={obj} /></group>;
}

export default function GlbPreview({ src }: { src: string }) {
  return (
    <Canvas camera={{ fov: 35 }} style={{ position: "fixed", inset: 0, background: "#F2E3D3" }} onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; }}>
      <hemisphereLight args={["#fff", "#b98", 0.6]} /><directionalLight position={[2, 3, 3]} intensity={2} />
      <Suspense fallback={null}><Model src={src} spin={new URLSearchParams(location.search).get("spin") === "1"} /></Suspense>
    </Canvas>
  );
}
