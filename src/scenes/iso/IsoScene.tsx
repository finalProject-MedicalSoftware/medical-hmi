import { useEffect, useMemo, useState } from "react";
import "./iso.css";
import { CareFace } from "../../face/CareFace";
import type { Build } from "./scenes3d";

/** Pemutar adegan isometrik: memanggil `build(t)` ±30 fps dan menempelkan wajah ke layar robot bila ada. */
export function IsoScene({ build, reduced, label, start = 2.4 }: { build: Build; reduced?: boolean; label: string; start?: number }) {
  const [t, setT] = useState(start);
  useEffect(() => {
    if (reduced) return;
    let raf = 0, last = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      if (now - last > 33) { last = now; setT(start + (now - t0) / 1000); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduced, start]);
  const frame = useMemo(() => build(t), [build, t]);
  return (
    <div className="iso nevo-iso" data-theme="dark" role="img" aria-label={label} style={{ width: "100%", height: "100%" }}>
      <svg className="iso-svg" viewBox="0 0 400 300" style={{ height: "100%" }}>
        <g dangerouslySetInnerHTML={{ __html: frame.svg }} />
        {frame.face && <g transform={frame.face.plane}><CareFace nested expression={frame.face.expression} reducedMotion /></g>}
      </svg>
    </div>
  );
}
