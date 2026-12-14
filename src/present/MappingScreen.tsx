import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { DUR, EASE } from "../motion";
import type { MappingInfo } from "../states/machine";

/**
 * Layar saat robot MEMETAKAN ruangan (state MAPPING), gaya "layar warna": seluruh layar berwarna nila (malam)
 * atau nila pucat (pagi) sehingga terlihat dari jauh. Wajah tetap di atas (ekspresi fokus, senang saat titik ditandai);
 * di bawah satu kata besar + waktu/posisi, jumlah titik besar di kanan. Kanan atas: kartu titik baru
 * (ACK MAPPING_FLAG FLAGGED, tampil FLAG_SHOW_MS) atau tiga titik terakhir. Tanpa radar, tanpa kedip.
 * Label titik dari gateway (`goal_name`), koordinat dari POSITION. Warna latar diatur Stage (`data-field="map"`).
 */
export const FLAG_SHOW_MS = 3200;
const fmt = (v: number | null) => (v === null ? "?" : v.toFixed(2).replace(".", ",").replace("-", "−"));
const pad = (n: number) => String(n).padStart(2, "0");

function FlagGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 21V4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 4.5h10.5l-2 3.75 2 3.75H6z" fill="currentColor" />
    </svg>
  );
}

export function MappingScreen({ mapping, reduced }: { mapping: MappingInfo | null; reduced: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const flags = mapping?.flags ?? [];
  const last = flags[flags.length - 1];
  const fresh = last && now - last.at < FLAG_SHOW_MS ? last : null;
  const secs = mapping ? Math.max(0, Math.floor((now - mapping.startedAt) / 1000)) : 0;
  const ease = reduced ? { duration: 0 } : { duration: DUR.base, ease: EASE.out };
  const pose = mapping?.pose ? `posisi ${fmt(mapping.pose.x)} · ${fmt(mapping.pose.y)} m` : null;
  const cover = mapping?.coverage != null ? `cakupan ${Math.round(mapping.coverage * 100)}%` : null;

  return (
    <div className="fieldS map" aria-live="polite">
      <div className="fs-top">
        <AnimatePresence mode="wait" initial={false}>
          {fresh ? (
            <motion.div key={`f${fresh.n}`} className="fs-chip" role="alert"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0, transition: ease }}
              exit={{ opacity: 0, transition: { duration: DUR.fast } }}>
              <span className="glyph"><FlagGlyph /></span>
              <span><b>Titik {fresh.n} · {fresh.label ?? "Titik tanpa nama"}</b><small>x {fmt(fresh.x)} · y {fmt(fresh.y)} m</small></span>
            </motion.div>
          ) : flags.length > 0 ? (
            <motion.ol key="list" className="fs-list" aria-label="Titik terakhir" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: ease }} exit={{ opacity: 0, transition: { duration: DUR.fast } }}>
              {flags.slice(-3).reverse().map((f) => (
                <li key={f.n}><span className="n">{f.n}</span><span className="l">{f.label ?? "Titik tanpa nama"}</span><span className="c">{fmt(f.x)} · {fmt(f.y)}</span></li>
              ))}
            </motion.ol>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="fs-bottom" role="status">
        <div>
          <h2>Memetakan</h2>
          <p className="fs-sub">{[`${pad(Math.floor(secs / 60))}:${pad(secs % 60)} berjalan`, pose, cover].filter(Boolean).join(" · ")}</p>
        </div>
        <p className="fs-big" aria-label={`${flags.length} titik ditandai`}>{flags.length}<small>titik</small></p>
      </div>
    </div>
  );
}
