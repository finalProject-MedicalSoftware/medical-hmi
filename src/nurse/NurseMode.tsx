import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { PinPad } from "../settings/PinPad";
import { loadPrefs } from "../prefs";
import type { HmiState } from "../states/machine";
import { STATE_LABELS } from "../states/machine";
import { Icon } from "../ui/Icon";
import { placementText } from "../meds/types";
import { buildQuiz } from "../meds/quiz";

const HOLD_MS = 2000;

/**
 * Mode perawat di layar robot: tekan-tahan pojok kanan atas 2 detik → PIN → panel.
 * Aksi yang didukung kontrak sekarang: lewati scan gelang (perawat memverifikasi manual), ulangi penjelasan,
 * minta bantuan perawat lewat web, cek pemahaman, tandai obat sudah diserahkan manual (PICKUP_CONFIRM). Buka tray / ulang antar butuh frame baru
 * dari dev robotik (ditampilkan nonaktif dengan keterangan).
 */
export interface NurseActions {
  /** henti darurat sudah ditangani perawat → layar kembali (frame lokal, tidak dikirim ke robot) */
  clearEstop?: () => void;
  /** henti darurat perangkat lunak → EMERGENCY_STOP ke robot (gateway juga kirim TELEOP nol + INTERRUPT) */
  emergencyStop?: () => void;
  overrideIdentity: () => void;
  replayAll: () => void;
  /** lompat ke layar ringkasan jadwal + QR informasi (untuk mempercepat uji) */
  skipToSummary: () => void;
  /** minta perawat datang (HMI_ATTENTION NURSE_REQUEST → web) */
  callNurse?: () => void;
  /** jawaban pasien atas pertanyaan yang dibacakan petugas */
  recordTeachBack: (correct: boolean) => void;
  confirmHandedOver: () => void;
  /** obat tidak diserahkan: robot membawanya kembali dan lanjut (PICKUP_CONFIRM collected:false) */
  skipStop: () => void;
}

type Guarded = "overrideIdentity" | "confirmHandedOver" | "skipStop";

export function NurseHotspot({ hmi, actions, onOpenSettings, openRequest = 0, onStage, teachBack = null }: { hmi: HmiState; actions: NurseActions; onOpenSettings?: () => void; /** naik 1 = buka panel lewat PIN (tombol di layar gelang tidak cocok) */ openRequest?: number; onStage?: (s: "closed" | "pin" | "open") => void; teachBack?: { asked: boolean; correct: boolean | null } | null }) {
  const [stage, setStage] = useState<"closed" | "pin" | "open">("closed");
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taps = useRef<number[]>([]);
  const enter = () => { cancel(); taps.current = []; setStage(loadPrefs().pinEnabled ? "pin" : "open"); };
  // tablet: tahan lama dekat teks panel memicu seleksi/menu konteks → pointercancel. Tangkap pointer + cegah keduanya.
  const start = (e: React.PointerEvent<HTMLDivElement>) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* abaikan */ }
    if (timer.current) clearTimeout(timer.current);
    setHolding(true);
    timer.current = setTimeout(enter, HOLD_MS);
    // cadangan: ketuk 5× dalam 2 detik
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 2000), now];
    if (taps.current.length >= 5) enter();
  };
  // Tindakan yang menentukan siapa menerima obat SELALU minta PIN, walau PIN Mode Perawat dimatikan.
  const verified = useRef(false);
  const pending = useRef<{ action: Guarded; sequence: number | null } | null>(null);
  useEffect(() => { if (stage === "closed") { verified.current = false; pending.current = null; } }, [stage]);
  useEffect(() => { if (openRequest > 0) setStage("pin"); }, [openRequest]);
  const stageCb = useRef(onStage);
  stageCb.current = onStage;
  useEffect(() => { stageCb.current?.(stage); }, [stage]);
  const [answered, setAnswered] = useState<boolean | null>(null);
  useEffect(() => { if (stage === "open") setAnswered(teachBack?.asked ? teachBack.correct : null); }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const quiz = useMemo(() => buildQuiz(hmi.brief), [hmi.brief]);
  const guarded = (action: Guarded) => () => {
    if (verified.current) { actions[action](); setStage("closed"); return; }
    pending.current = { action, sequence: hmi.sequence }; setStage("pin");
  };
  const onPin = () => {
    verified.current = true;
    const p = pending.current;
    pending.current = null;
    // Robot bisa berpindah tujuan selama PIN diketik: tindakan untuk pasien lama tidak dijalankan, panel dibuka lagi.
    if (!p || p.sequence !== hmi.sequence || hmi.state === "EMERGENCY_STOP" || hmi.state === "MOVING") { setStage("open"); return; }
    actions[p.action](); setStage("closed");
  };
  const cancel = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setHolding(false); };
  const prefs = loadPrefs();
  const pin = prefs.pin;
  const items = hmi.brief?.items ?? [];
  const act = (fn: () => void) => () => { fn(); setStage("closed"); };
  return (
    <>
      <div className="nurseHotspot" data-holding={holding ? "" : undefined} aria-label="Mode perawat (tekan tahan 2 detik atau ketuk 5 kali)" onPointerDown={start} onPointerUp={cancel} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()}>
        <svg className="nurseRing" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" /></svg>
      </div>
      {stage === "pin" && <div className="nurseOverlay"><PinPad pin={pin} title="Mode perawat" onSuccess={onPin} onCancel={() => setStage("closed")} /></div>}
      {stage === "open" && (
        <div className="nurseOverlay">
          <motion.div className="nursePanel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
            <header>
              <div><h2>{STATE_LABELS[hmi.state]}{hmi.sequence ? ` · tujuan ${hmi.sequence}` : ""}</h2><p className="rsMeta">Mode perawat</p></div>
              <div className="nurseTopBtns">
                {onOpenSettings && <button className="ghost settingsBtn" onClick={() => { setStage("closed"); onOpenSettings(); }}><Icon name="wrench" />Pengaturan</button>}
                <button className="ghost" onClick={() => setStage("closed")}>Tutup</button>
              </div>
            </header>
            <section>
              <h3>Isi tray untuk tujuan ini</h3>
              {hmi.brief?.placement && <p className="nursePlacement"><b>{placementText(hmi.brief.placement)}</b></p>}
              {items.length ? (
                <ul className="nurseItems">{items.map((it, i) => <li key={i}><b>{it.name}</b><span>{it.quantity} {it.unit}</span><small>{it.instructions}</small></li>)}</ul>
              ) : <p className="muted">Belum ada data obat (robot belum tiba atau BRIEF belum diterima).</p>}
              {hmi.brief?.patient && <p className="muted">Pasien: {hmi.brief.patient.initials || "-"}{hmi.brief.patient.allergies.length ? ` · Alergi: ${hmi.brief.patient.allergies.join(", ")}` : ""}</p>}
            </section>
            {quiz && (
              <section>
                <h3>Cek pemahaman (petugas membacakan, pasien menjawab lisan)</h3>
                <p>{quiz.question} <span className="muted">Pilihan: {quiz.options.join(", ")}. Jawaban benar: <b>{quiz.options[quiz.answer]}</b></span></p>
                <div className="nurseQuiz">
                  {([[true, "Pasien menjawab benar"], [false, "Pasien menjawab salah"]] as const).map(([v, label]) => (
                    <button key={label} aria-pressed={answered === v} onClick={() => { setAnswered(v); actions.recordTeachBack(v); }}>{label}</button>
                  ))}
                </div>
              </section>
            )}
            <section className="nurseActions">
              {actions.emergencyStop && hmi.state !== "EMERGENCY_STOP" && <button className="estopClear" onClick={act(actions.emergencyStop)}>STOP DARURAT robot</button>}
              {hmi.state === "EMERGENCY_STOP" && actions.clearEstop && <button className="estopClear" disabled={hmi.estopLatched} onClick={act(actions.clearEstop)}>{hmi.estopLatched ? "Menunggu operator melepas henti darurat dari web" : "Henti darurat sudah ditangani"}</button>}
              <button onClick={guarded("overrideIdentity")} disabled={!hmi.brief?.patient}>Identitas sudah saya cek (lewati scan)</button>
              <button onClick={act(actions.replayAll)} disabled={!hmi.brief}>Ulangi penjelasan dari awal</button>
              {actions.callNurse && <button onClick={act(actions.callNurse)}>Minta bantuan perawat lewat web</button>}
              <button onClick={guarded("confirmHandedOver")} disabled={!(hmi.brief?.rotateSequence ? ["WAITING_PICKUP"] : ["ARRIVED", "PRESENTING", "ROTATING", "WAITING_PICKUP"]).includes(hmi.state)}>Obat sudah saya serahkan (konfirmasi manual)</button>
              <button onClick={guarded("skipStop")} disabled={!(["ARRIVED", "PRESENTING", "ROTATING", "WAITING_PICKUP"].includes(hmi.state) && !!hmi.brief) && !(hmi.state === "NOT_COLLECTED" && !!hmi.skip && (!hmi.skip.ready || !!hmi.skip.held))}>Obat tidak diserahkan, robot lanjut</button>
              <button onClick={act(actions.skipToSummary)} disabled={!hmi.brief || !["ARRIVED", "PRESENTING"].includes(hmi.state)}>Lewati penjelasan (langsung ke QR informasi)</button>
            </section>
          </motion.div>
        </div>
      )}
    </>
  );
}
