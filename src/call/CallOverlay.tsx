import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Face, type FaceMode } from "../face/Face";
import { DUR, EASE } from "../motion";
import type { CallState } from "./callMachine";
import { useVoiceLevel } from "./voiceLevel";

/** Suara perawat diputar lewat <audio> tersembunyi. Bila autoplay diblokir, perawat di samping ranjang mengetuk sekali. */
function RemoteAudio({ stream, volume }: { stream: MediaStream | null; volume: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    el.volume = Math.min(1, Math.max(0, volume));
    if (stream) el.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, [stream, volume]);
  return (
    <>
      <audio ref={ref} autoPlay />
      {blocked && <button className="callV-unblock" onClick={() => ref.current?.play().then(() => setBlocked(false))}>Ketuk untuk menyalakan suara</button>}
    </>
  );
}

export interface CallOverlayProps {
  call: CallState; local: MediaStream | null; remote: MediaStream | null; error: string | null;
  mode?: FaceMode; volume?: number; reduced?: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Panggilan SUARA dengan perawat (tanpa sentuhan pasien). Satu elemen menonjol: wajah robot, mulutnya
 * bergerak hanya saat suara perawat terdengar. Sisanya tenang: papan nama perawat (kiri atas), meter
 * mikrofon tablet (kiri bawah), satu kalimat petunjuk (bawah). Tidak ada tombol untuk pasien:
 * mengangkat otomatis, mengakhiri dari web.
 */
export function CallOverlay({ call, local, remote, error, mode = "care", volume = 1, reduced = false }: CallOverlayProps) {
  const active = call.phase === "active";
  const live = call.phase === "connecting" || active;
  const nurse = useVoiceLevel(remote, active);
  const mic = useVoiceLevel(local, live);

  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) { setStartedAt(null); return; }
    setStartedAt(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  const secs = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;

  const name = call.peer?.name ?? null;
  const role = call.peer?.role === "DOCTOR" ? "Dokter" : "Perawat";
  const status = call.phase === "active" ? `Tersambung · ${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`
    : call.phase === "ended" ? "Panggilan selesai" : call.phase === "outgoing" ? "Memanggil" : "Menyambungkan";
  const caption = call.phase === "ended" ? (call.reason === "NO_ANSWER" ? `${role} belum menjawab. Robot melanjutkan` : "Panggilan selesai. Semoga lekas sembuh")
    : call.phase === "outgoing" ? `Memanggil ${role.toLowerCase()}, mohon tunggu`
    : active ? (nurse.speaking ? `${role} sedang berbicara` : "Silakan bicara, suara Anda terdengar")
    : `${name ? `${role} ${name}` : role} ingin berbicara dengan Anda`;
  const expression = call.phase === "ended" ? "happy" : active ? "friendly" : "calling";
  const fade = reduced ? { duration: 0 } : { duration: DUR.callIn, ease: EASE.out };

  return (
    <AnimatePresence>
      {call.phase !== "idle" && (
        <motion.div key="call" className="callV" role="dialog" aria-label={`Panggilan suara dengan ${name ?? role}`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
          <div className="callV-face" aria-hidden="true">
            <Face mode={mode} expression={expression} speaking={active && nurse.speaking} reducedMotion={reduced} interactive={false} plain />{/* layar panggilan selalu gelap: Lentera memakai mata krem tanpa latar sendiri */}
          </div>

          <motion.div className="callV-plate" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={fade}>
            <span className="role">{role}</span>
            <span className="name">{name ?? `${role} jaga`}</span>
            <span className="status" data-live={active || undefined}>{status}</span>
          </motion.div>

          {live && (
            <div className="callV-mic" role="status" aria-label={`Mikrofon tablet aktif, level ${mic.level} dari 5`}>
              <span className="bars" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <b key={i} data-on={mic.level >= i || undefined} />)}</span>
              Mikrofon aktif
            </div>
          )}

          <p className="callV-caption" aria-live="polite">{caption}</p>
          {error && <p className="callV-error" role="alert">{error}</p>}
          {live && <RemoteAudio stream={remote} volume={volume} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
