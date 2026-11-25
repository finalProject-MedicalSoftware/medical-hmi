import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Character, newPose, type PersonPose } from "./Character";
import { Robot, newRig } from "./Robot";

/** QA karakter: ?view=char&who=patient|nurse|robot&pose=t|stand|sit|wave&zoom=face&yaw=<rad> */
function Env() {
  const { gl, scene } = useThree();
  useEffect(() => { scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.4; }, [gl, scene]);
  return null;
}
export default function CharPreview() {
  const q = new URLSearchParams(location.search);
  const who = q.get("who") ?? "patient", pose = q.get("pose") ?? "stand", face = q.get("zoom") === "face";
  const p = useRef<PersonPose>(newPose());
  p.current.sit = pose === "sit" || pose === "wave" ? 1 : 0;
  if (pose === "wave") p.current.handL = new THREE.Vector3(0.3, 1.1, 0.14);
  return (
    <Canvas shadows camera={{ fov: 30, position: face ? [0, 1.06, 0.9] : [0, 0.7, 3.2] }} style={{ position: "fixed", inset: 0, background: "#F2E3D3" }}
      onCreated={({ camera, gl }) => { camera.lookAt(0, face ? 1.06 : 0.62, 0); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.92; }}>
      <Env /><hemisphereLight args={["#FFF3E6", "#B08268", 0.45]} /><directionalLight position={[2, 3, 3]} intensity={2.1} castShadow />
      <directionalLight position={[-2.5, 3, -3]} color="#BFE0FF" intensity={1.3} />
      <Suspense fallback={null}>
        {pose === "t" ? <primitive object={new THREE.Group()} /> : null}
        {who === "robot" ? <group rotation-y={Number(q.get("yaw") ?? 0)}><Robot rig={{ current: newRig() }} /></group> : <Character url={`/models3d/${who}.glb`} pose={p} hair={who === "nurse" ? "#2A1C15" : "#3B2418"} skin={who === "nurse" ? "#D9A27C" : "#F2BE98"} />}
      </Suspense>
    </Canvas>
  );
}
