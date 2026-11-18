import { useEffect, useMemo, useState } from "react";
import "./iso.css";
import { buildRobotSvg, pickupPose, rotateAzimuth } from "./robot3d";

/** Adegan 3D isometrik robot: `rotate` (robot berputar 180°) dan `pickup` (tangan mengambil obat dari tray). */
export function IsoRobotScene({ mode, reduced }: { mode: "rotate" | "pickup"; reduced?: boolean }) {
  const [t, setT] = useState(mode === "rotate" ? 2.6 : 1.8);
  useEffect(() => {
    if (reduced) return;
    let raf = 0, last = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      if (now - last > 33) { last = now; setT((now - t0) / 1000 + (mode === "rotate" ? 0 : 0)); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduced, mode]);

  const svg = useMemo(
    () => (mode === "rotate" ? buildRobotSvg({ az: rotateAzimuth(t), pill: { x: -62, y: -14, z: 36 } }) : buildRobotSvg(pickupPose(t))),
    [mode, t],
  );
  return (
    <div className="iso nevo-iso" data-theme="dark" role="img"
      aria-label={mode === "rotate" ? "Robot berputar 180 derajat agar tempat obat menghadap Anda" : "Ambil obat dari tempat obat di belakang robot"}
      style={{ width: "100%", height: "100%" }}>
      <svg className="iso-svg" viewBox="0 0 400 300" style={{ height: "100%" }} dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}
