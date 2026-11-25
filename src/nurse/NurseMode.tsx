import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { PinPad } from "../settings/PinPad";
import { loadPrefs } from "../prefs";
import type { HmiState } from "../states/machine";
import { STATE_LABELS } from "../states/machine";

/**
 * Mode perawat di layar robot: tekan-tahan pojok kanan atas 2 detik → PIN → panel.
 * Aksi yang didukung kontrak sekarang: lewati scan gelang (perawat memverifikasi manual), ulangi penjelasan,
 * panggil dokter, tandai obat sudah diserahkan manual (PICKUP_CONFIRM). Buka tray / ulang antar butuh frame baru
 * dari dev robotik (ditampilkan nonaktif dengan keterangan).
 */
export interface NurseActions {
  overrideIdentity: () => void;
  replayAll: () => void;
  callDoctor?: () => void;
  confirmHandedOver: () => void;
}

export function NurseHotspot({ hmi, actions }: { hmi: HmiState; actions: NurseActions }) {
  const [stage, setStage] = useState<"closed" | "pin" | "open">("closed");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // tablet: tahan lama dekat teks panel memicu seleksi/menu konteks → pointercancel. Tangkap pointer + cegah keduanya.
  const start = (e: React.PointerEvent<HTMLDivElement>) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* abaikan */ }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStage("pin"), 2000);
  };
  const cancel = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const pin = loadPrefs().pin;
  const items = hmi.brief?.items ?? [];
  const act = (fn: () => void) => () => { fn(); setStage("closed"); };
  return (
    <>
      <div className="nurseHotspot" aria-label="Mode perawat (tekan tahan 2 detik)" onPointerDown={start} onPointerUp={cancel} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()} />
      {stage === "pin" && <div className="nurseOverlay"><PinPad pin={pin} onSuccess={() => setStage("open")} onCancel={() => setStage("closed")} /></div>}
      {stage === "open" && (
        <div className="nurseOverlay">
          <motion.div className="nursePanel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
            <header>
              <div><p className="rsEyebrow">Mode perawat</p><h2>{STATE_LABELS[hmi.state]}{hmi.sequence ? ` · tujuan ${hmi.sequence}` : ""}</h2></div>
              <button className="ghost" onClick={() => setStage("closed")}>Tutup</button>
            </header>
            <section>
              <h3>Isi tray untuk tujuan ini</h3>
              {items.length ? (
                <ul className="nurseItems">{items.map((it, i) => <li key={i}><b>{it.name}</b><span>{it.quantity} {it.unit}</span><small>{it.instructions}</small></li>)}</ul>
              ) : <p className="muted">Belum ada data obat (robot belum tiba atau BRIEF belum diterima).</p>}
              {hmi.brief?.patient && <p className="muted">Pasien: {hmi.brief.patient.initials || "-"}{hmi.brief.patient.allergies.length ? ` · Alergi: ${hmi.brief.patient.allergies.join(", ")}` : ""}</p>}
            </section>
            <section className="nurseActions">
              <button onClick={act(actions.overrideIdentity)} disabled={!hmi.brief?.patient}>Identitas sudah saya cek (lewati scan)</button>
              <button onClick={act(actions.replayAll)} disabled={!hmi.brief}>Ulangi penjelasan dari awal</button>
              {actions.callDoctor && <button onClick={act(actions.callDoctor)}>Panggil dokter</button>}
              <button onClick={act(actions.confirmHandedOver)} disabled={hmi.state !== "WAITING_PICKUP"}>Obat sudah saya serahkan (konfirmasi manual)</button>
              <button disabled title="Butuh frame TRAY_OPEN dari dev robotik">Buka tray (menunggu dukungan robot)</button>
              <button disabled title="Butuh frame REDELIVER dari backend/robot">Ulang pengantaran (menunggu dukungan robot)</button>
            </section>
          </motion.div>
        </div>
      )}
    </>
  );
}
