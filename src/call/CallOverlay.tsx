import { useEffect, useRef, useState } from "react";
import type { CallState } from "./callMachine";

function Video({ stream, muted, className }: { stream: MediaStream | null; muted?: boolean; className: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) el.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, [stream]);
  return (
    <>
      <video ref={ref} className={className} autoPlay playsInline muted={muted} />
      {blocked && <button className="call-unmute" onClick={() => ref.current?.play().then(() => setBlocked(false))}>Ketuk untuk menyalakan suara</button>}
    </>
  );
}

export interface CallOverlayProps {
  call: CallState; local: MediaStream | null; remote: MediaStream | null; error: string | null;
  onAccept: () => void; onDecline: () => void; onHangup: () => void;
}

/** Layar panggilan: dering masuk, menyambung, video dokter penuh + pratinjau sendiri, tombol akhiri besar. */
export function CallOverlay({ call, local, remote, error, onAccept, onDecline, onHangup }: CallOverlayProps) {
  if (call.phase === "idle") return null;
  const who = call.peer?.name ?? (call.peer?.role === "NURSE" ? "Perawat" : "Dokter");
  const live = call.phase === "connecting" || call.phase === "active";
  return (
    <div className="call-overlay" role="dialog" aria-label="Panggilan video">
      {live && <Video stream={remote} className="call-remote" />}
      {live && <Video stream={local} muted className="call-local" />}
      <div className="call-info">
        {call.phase === "incoming" && <><div className="call-title">{who} memanggil</div><div className="call-sub">Layar akan terhubung otomatis</div></>}
        {call.phase === "outgoing" && <><div className="call-title">Memanggil dokter…</div><div className="call-sub">Mohon tunggu</div></>}
        {call.phase === "connecting" && <div className="call-title">Menyambung…</div>}
        {call.phase === "active" && <div className="call-title small">{who}</div>}
        {call.phase === "ended" && <div className="call-title">Panggilan selesai</div>}
        {error && <div className="call-error" role="alert">{error}</div>}
      </div>
      {(call.phase === "active" || call.phase === "connecting") && <div className="call-live" aria-live="polite">● Kamera dan mikrofon aktif</div>}
      <div className="call-actions">
        {call.phase === "incoming" && <button className="call-btn ok" onClick={onAccept}>Jawab</button>}
        {call.phase === "incoming" && <button className="call-btn end" onClick={onDecline}>Tolak</button>}
        {(call.phase === "outgoing" || call.phase === "connecting" || call.phase === "active") && <button className="call-btn end" onClick={onHangup}>Akhiri</button>}
      </div>
    </div>
  );
}
