import { Canvas, useLoader } from "@react-three/fiber";
import { Suspense, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { BriefPlacement } from "../meds/types";
import { placementText } from "../meds/types";

/**
 * Dua rak tray dari public/models3d/tray.glb (dibuat dengan Sculta, sumbernya tools/sculta/tray.sculta).
 * Sengaja ringan: hanya digambar saat ada perubahan, tanpa bayangan dan tanpa peta lingkungan.
 */
const SRC = `${import.meta.env.BASE_URL}models3d/tray.glb`;

function Shelf({ y, hit }: { y: number; hit: number | null }) {
  const { scene } = useLoader(GLTFLoader, SRC);
  const obj = useMemo(() => {
    const copy = scene.clone(true);
    copy.getObjectByName(`cup_${hit}`)?.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = new THREE.MeshStandardMaterial({ color: "#12b981", roughness: 0.5 });
    });
    return copy;
  }, [scene, hit]);
  return <primitive object={obj} position-y={y} />;
}

export default function TrayModel({ placement }: { placement: BriefPlacement | null }) {
  const label = placement ? `Model dua tray. Kompartemen pasien: ${placementText(placement)}.` : "Model dua tray, masing-masing enam kompartemen.";
  return (
    <div role="img" aria-label={label} style={{ height: 320 }}>
      <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 30, position: [0, 0.52, 0.8] }} onCreated={({ camera }) => camera.lookAt(0, 0.02, 0)}>
        <hemisphereLight args={["#ffffff", "#8a919c", 1.6]} />
        <directionalLight position={[1, 2, 2]} intensity={1.6} />
        <Suspense fallback={null}>
          {[1, 2].map((tray) => <Shelf key={tray} y={tray === 1 ? 0.09 : -0.13} hit={placement?.tray === tray ? placement.compartment : null} />)}
        </Suspense>
      </Canvas>
    </div>
  );
}
