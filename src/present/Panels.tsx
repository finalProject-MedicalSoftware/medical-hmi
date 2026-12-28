import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { SPRING } from "../motion";
import { formatAmount } from "../meds/steps";
import { placementText, type Brief, type BriefPlacement } from "../meds/types";
import { traySvg } from "./tray3d";
import "../settings/iso/iso.css";
import { WristbandScan, type ScanMethod } from "../identity/WristbandScan";

/** Panel interaktif di depan pasien (di atas adegan 3D, di bawah gelembung wajah). Tombol besar ≥ 72 px untuk lansia. */

export function IdentifyPanel({ mrnHash, initials, status, onResult, onRescan, onCallNurse, nurseCalled = false, onStaff }: {
  mrnHash: string; initials: string; status: "waiting" | "retry" | "blocked" | "ok";
  onResult: (v: "match" | "mismatch", m: ScanMethod) => void;
  onRescan?: () => void; onCallNurse?: () => void; nurseCalled?: boolean; onStaff?: () => void;
}) {
  return (
    <motion.div className="hmiPanel identify" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={SPRING.soft}>
      <WristbandScan mrnHash={mrnHash} active={status === "waiting" || status === "retry"} onResult={onResult} />
      <div className="identifyText">
        <h2>{status === "ok" ? "Gelang cocok" : status === "blocked" ? "Gelang tidak cocok" : "Tunjukkan gelang Anda"}</h2>
        <p>
          {status === "ok" ? `Terima kasih, ${initials ? initials.replace(/\.$/, "") : "Bapak/Ibu"}.`
            : status === "blocked" ? "Obat ini bukan untuk gelang tersebut. Perawat akan membantu."
            : status === "retry" ? "Belum cocok. Dekatkan kode QR di gelang ke kamera, pelan-pelan."
            : "Dekatkan kode QR di gelang ke kamera di atas layar."}
        </p>
        {status === "blocked" && (
          <div className="identifyActions">
            {onRescan && <button type="button" onClick={onRescan}>Pindai lagi</button>}
            {onCallNurse && <button type="button" onClick={onCallNurse} disabled={nurseCalled}>{nurseCalled ? "Perawat sudah dipanggil" : "Panggil perawat"}</button>}
            {onStaff && <button type="button" onClick={onStaff}>Khusus perawat (PIN)</button>}
          </div>
        )}
        {initials && status !== "blocked" && <p className="muted">Untuk pasien: <b>{initials}</b></p>}
      </div>
    </motion.div>
  );
}

/** Konfirmasi ambil tanpa menyentuh layar: pasien menunjukkan gelang sekali lagi SESUDAH obatnya diambil. */
export function RescanCard({ mrnHash, onResult }: { mrnHash: string; onResult: (v: "match" | "mismatch", m: ScanMethod) => void }) {
  return (
    <motion.div className="rescanCard" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={SPRING.soft}>
      <WristbandScan mrnHash={mrnHash} active onResult={onResult} />
      <p><b>Obat sudah Anda ambil?</b> Tunjukkan gelang sekali lagi.</p>
    </motion.div>
  );
}

export function AllergyCard({ allergies }: { allergies: string[] }) {
  return (
    <motion.div className="hmiPanel allergy" role="alert" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: [0.85, 1.04, 1], opacity: 1 }} transition={{ duration: 0.7 }}>
      <svg viewBox="0 0 24 24" width="72" height="72" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z" fill="#FDE68A" stroke="#B45309" strokeWidth="1.6" strokeLinejoin="round" /><path d="M12 9v5M12 17v.5" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" /></svg>
      <div>
        <h2>Catatan alergi</h2>
        <p className="allergyList">{allergies.join(" · ")}</p>
        <p className="muted">Bila ragu dengan obat yang dibawa robot, lambaikan tangan saat robot bertanya, atau panggil perawat.</p>
      </div>
    </motion.div>
  );
}

const SLOT_SETS: Record<number, string[]> = { 1: ["Pagi"], 2: ["Pagi", "Malam"], 3: ["Pagi", "Siang", "Malam"], 4: ["Pagi", "Siang", "Sore", "Malam"] };
const SLOTS = ["Pagi", "Siang", "Sore", "Malam"];

export function SummaryPanel({ brief, onQrShown }: { brief: Brief; onQrShown: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!brief.scheduleUrl) return;
    let alive = true;
    QRCode.toDataURL(brief.scheduleUrl, { errorCorrectionLevel: "M", margin: 1, width: 360 }).then((d) => { if (alive) { setQr(d); onQrShown(); } }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief.scheduleUrl]);
  return (
    <motion.div className="hmiPanel summary" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={SPRING.soft}>
      <table>
        <thead><tr><th>Obat</th>{SLOTS.map((s) => <th key={s}>{s}</th>)}</tr></thead>
        <tbody>
          {brief.items.map((it, k) => {
            const d = it.dose;
            const slots = d && d.route !== "INJECTION" ? SLOT_SETS[d.timesPerDay] ?? [] : [];
            return (
              <motion.tr key={k} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + k * 0.18 }}>
                <td><b>{it.name}</b><small>{d?.route === "INJECTION" ? "Disuntik perawat" : d ? "" : it.instructions}</small></td>
                {SLOTS.map((s) => <td key={s}>{slots.includes(s) ? <span className="dose">{formatAmount(d!.amount)} {d!.unit}</span> : <span className="none">–</span>}</td>)}
              </motion.tr>
            );
          })}
        </tbody>
      </table>
      {qr && (
        <motion.div className="qrBox" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...SPRING.pop, delay: 0.6 }}>
          <img src={qr} width={240} height={240} alt="QR jadwal minum obat untuk keluarga" />
          <span>Pindai untuk menyimpan jadwal</span>
        </motion.div>
      )}
    </motion.div>
  );
}

/** "Ulangi" dan "Belum paham" saat obat dijelaskan. */
/** Denah tempat obat (dilihat dari belakang robot): kotak pasien ini disorot. */
/**
 * Tempat obat: gambar 3D bagian belakang robot (present/tray3d.ts) dengan kompartemen pasien berwarna hijau,
 * bersama teks letak yang sama. `taken` = sesudah konfirmasi ambil (PHASE COLLECTED): kompartemen kosong.
 */
export function TrayPanel({ placement, taken = false }: { placement: BriefPlacement; taken?: boolean }) {
  const svg = useMemo(() => traySvg(placement, taken), [placement, taken]);
  const rak = placement.tray === 1 ? "atas" : "bawah";
  return (
    <motion.div className="hmiPanel trayPanel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={SPRING.soft}
      aria-label={taken ? `Obat di ${placementText(placement)} sudah diambil` : `Obat Anda di ${placementText(placement)}`}>
      <div className="trayText">
        {taken ? (
          <>
            <h2>Sudah diambil</h2>
            <p>Kompartemen {placement.compartment} di rak {rak} sudah kosong.</p>
          </>
        ) : (
          <>
            <p className="muted">Obat Anda ada di</p>
            <h2>Tray {placement.tray} ({rak})<br />Kompartemen {placement.compartment}</h2>
            <p>Di belakang robot, cari kotak bernomor {placement.compartment} di rak {rak}. Ambil semua obat di kotak itu.</p>
            <p className="muted">Kotak lain milik pasien lain. Bila ragu, tunggu perawat.</p>
          </>
        )}
      </div>
      <div className="trayArt iso" data-theme="light" dangerouslySetInnerHTML={{ __html: svg }} />
    </motion.div>
  );
}
