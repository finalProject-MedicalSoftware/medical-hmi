import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { HmiState, InitInfo } from "../states/machine";
import { DUR, EASE, SPRING } from "../motion";
import { Icon, type IconName } from "../ui/Icon";

/**
 * Layar status robot (pola RobotInitDisplay nevo-app/tifa-app, diredesain untuk pasien):
 *  BOOTING     – BootScreen: "layar warna" grafit (malam) / kertas (pagi) dari frame INIT nevo_diagnostic_node
 *                (nevo.service = navigasi, nevo-mapping.service = pemetaan). Satu kata besar, detik besar, 3 langkah = 3 ruas.
 *  ERROR       – galat robot dengan alasan + apa yang dilakukan pasien.
 *  LOW_BATTERY – baterai rendah, robot kembali mengisi daya.
 *  STUCK       – robot tertahan; minta beri jalan. Robot tidak melanjutkan sendiri (menunggu perintah operator).
 * Kalimat untuk pasien menenangkan; pesan mentah robot hanya baris kecil (untuk teknisi/perawat).
 */

const TONE: Record<string, { cls: string; label: string }> = {
  OK: { cls: "ok", label: "Siap" }, ACTIVE: { cls: "ok", label: "Berjalan" },
  WAIT: { cls: "wait", label: "Diperiksa" }, INACTIVE: { cls: "off", label: "Tidak aktif" },
  SKIP: { cls: "off", label: "Tidak dipakai" }, FAIL: { cls: "bad", label: "Gagal" },
  FAILED: { cls: "bad", label: "Gagal" }, UNKNOWN: { cls: "off", label: "Belum diketahui" },
};

/** Detik berjalan: angka dari robot + waktu sejak frame terakhir (diagnostic diam selama masa tenggang). */
function useElapsed(init: InitInfo | null, active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  if (!init) return 0;
  return Math.max(0, (init.elapsedSec ?? 0) + Math.floor((now - init.at) / 1000));
}

/** Kemajuan 0..1: dari timeout_sec bila ada; selain itu per tahap (+ rincian topik yang sudah siap). Tidak pernah 100% sebelum READY. */
export function progressOf(init: InitInfo | null, sec: number) {
  if (!init) return 0.12;
  if (init.stage === "READY") return 1;
  if (init.timeoutSec) return Math.min(0.95, Math.max(0.08, sec / init.timeoutSec));
  if (init.stage === "BOOT") return 0.1 + 0.22 * Math.min(1, sec / 30);
  const total = init.checks.length, ok = init.checks.filter((c) => c.state === "OK" || c.state === "ACTIVE").length;
  return total ? 0.36 + 0.56 * (ok / total) : 0.36 + 0.5 * (1 - Math.exp(-sec / 90));
}

/** Isi tiap ruas (0..1): ruas sebelum tahap sekarang penuh, ruas sekarang mengikuti kemajuan, sesudahnya kosong. */
export function segmentsOf(init: InitInfo | null, progress: number): [number, number, number] {
  const at = !init || init.stage === "BOOT" ? 0 : init.stage === "CHECK" ? 1 : 2;
  if (init?.stage === "READY") return [1, 1, 1];
  return [0, 1, 2].map((i) => (i < at ? 1 : i > at ? 0 : Math.min(0.92, Math.max(0.08, progress * 3 - at)))) as [number, number, number];
}

/** Layar persiapan (BOOTING) bergaya "layar warna"; latar diatur Stage (`data-field="boot"`), wajah di atas. */
export function BootScreen({ init, reduced = false }: { init: InitInfo | null; reduced?: boolean }) {
  const sec = useElapsed(init, true);
  const mapping = init?.mode === "MAPPING";
  const labels = ["Menyalakan sistem", mapping ? "Memeriksa sensor gerak" : "Memeriksa peta & posisi", mapping ? "Siap memetakan" : "Siap melayani"];
  const segs = segmentsOf(init, progressOf(init, sec));
  const at = segs.findIndex((v) => v < 1);
  const step = labels[at === -1 ? 2 : at];
  const modeText = init?.mode ? (mapping ? "Mode pemetaan" : "Mode navigasi") : null;
  return (
    <div className="fieldS boot" role="status" aria-live="polite">
      <p className="fs-note">Mohon tunggu sebentar</p>
      <div className="fs-bottom">
        <div>
          <h2>Bersiap</h2>
          <p className="fs-sub">{[modeText, step].filter(Boolean).join(" · ")}</p>
        </div>
        <p className="fs-big" aria-label={`${sec} detik`}>{sec}<small>dtk</small></p>
      </div>
      <ol className="fs-seg" aria-label="Langkah persiapan">
        {labels.map((l, i) => (
          <li key={l} aria-label={`${l}${segs[i] >= 1 ? ", selesai" : i === at ? ", sedang berjalan" : ""}`}>
            <motion.i initial={false} animate={{ scaleX: segs[i] }} transition={{ duration: reduced ? 0 : DUR.slow, ease: EASE.out }} />
          </li>
        ))}
      </ol>
      {init && init.checks.length > 0 && (
        <ul className="fs-checks">
          {init.checks.map((c) => { const t = TONE[c.state] ?? TONE.UNKNOWN; return <li key={c.id} data-tone={t.cls}>{c.label} <b>{t.label}</b></li>; })}
        </ul>
      )}
      {init?.message && <p className="fs-tech">{init.message}</p>}
    </div>
  );
}

export function RobotStatus({ hmi }: { hmi: HmiState; reduced?: boolean }) {
  const s = hmi.state;
  const show = s === "ERROR" || s === "LOW_BATTERY" || s === "STUCK";
  const content = (() => {
    switch (s) {
      case "ERROR": return {
        tone: "bad", icon: "alert" as IconName, eyebrow: "Perlu bantuan petugas", title: "Robot mengalami kendala",
        text: "Obat Anda tetap aman. Petugas sudah diberi tahu dan akan membantu.",
      };
      case "LOW_BATTERY": return {
        tone: "warn", icon: "battery" as IconName, eyebrow: `Baterai ${hmi.battery != null ? Math.round(hmi.battery) + "%" : "rendah"}`, title: "Robot perlu mengisi daya",
        text: "Robot akan kembali ke tempat pengisian. Obat berikutnya diantar setelah baterai cukup.",
      };
      default: return {
        tone: "warn", icon: "hand" as IconName, eyebrow: "Jalan tertahan", title: "Mohon beri jalan",
        text: "Ada yang menghalangi robot. Robot berhenti dan menunggu petugas.",
      };
    }
  })();
  const tech = s === "ERROR" ? hmi.error : null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={s} className={`robotStatus ${content.tone}`} initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20 }} transition={SPRING.soft} role="status" aria-live="polite">
          <div className="rsHead">
            <span className="rsBadge"><Icon name={content.icon} size="52%" strokeWidth={2.4} /></span>
            <div>
              <h2>{content.title}</h2>
              <p className="rsMeta">{content.eyebrow}</p>
            </div>
          </div>
          <p className="rsText">{content.text}</p>
          {tech && <p className="rsTech">{tech}</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
