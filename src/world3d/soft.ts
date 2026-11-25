import * as THREE from "three";

/**
 * Gaya render "3D lembut" ala film animasi (referensi: karakter 3D motion graphic): tanpa garis tepi,
 * material fisik halus (sheen kain, kilap ringan), dipasang sekali setelah adegan dibuat. Idempoten.
 * Mesh dengan userData.keep dibiarkan (mis. kulit/mata yang materialnya sudah diatur sendiri).
 */
export function softify(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.keep || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material)) return;
    const src = m.material;
    if (!(src instanceof THREE.MeshStandardMaterial) || src instanceof THREE.MeshPhysicalMaterial) return;
    const p = new THREE.MeshPhysicalMaterial({
      color: src.color, emissive: src.emissive, emissiveIntensity: src.emissiveIntensity, map: src.map,
      transparent: src.transparent, opacity: src.opacity, side: src.side,
      roughness: Math.min(src.roughness, 0.62), metalness: src.metalness,
      sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color("#ffffff"),
    });
    src.dispose();
    m.material = p;
  });
}
