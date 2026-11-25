import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { HmiState, InitCheck, InitInfo } from "../states/machine";
import { DUR, EASE, LOOP, SPRING, STAGGER } from "../motion";
import { Icon, type IconName } from "../ui/Icon";

/**
 * Layar status robot (pola RobotInitDisplay nevo-app/tifa-app, diredesain untuk pasien):
 *  BOOTING     – persiapan dari frame INIT nevo_diagnostic_node (nevo.service = navigasi, nevo-mapping.service = pemetaan).
 *                Cincin progres DIAM (busur terisi per tahap + detik berjalan) dan 3 langkah; rincian topik bila robot mengirimnya.
 *  ERROR       – galat robot dengan alasan + apa yang dilakukan pasien.
 *  LOW_BATTERY – baterai rendah, robot kembali mengisi daya.
 *  STUCK       – robot tertahan; minta beri jalan.
 * Kalimat untuk pasien menenangkan; pesan mentah robot hanya baris kecil (untuk teknisi/perawat).
 */

const TONE: Record<string, { cls: string; label: string }> = {
  OK: { cls: "ok", label: "Siap" }, ACTIVE: { cls: "ok", label: "Berjalan" },
  WAIT: { cls: "wait", label: "Diperiksa" }, INACTIVE: { cls: "off", label: "Tidak aktif" },
  SKIP: { cls: "off", label: "Tidak dipakai" }, FAIL: { cls: "bad", label: "Gagal" },
  FAILED: { cls: "bad", label: "Gagal" }, UNKNOWN: { cls: "off", label: "Belum diketahui" },
};
const CHECK_ICON: Record<string, IconName> = { map: "map", amcl: "pin", odom: "wheel", nav_service: "power", mapping_service: "power" };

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
function progressOf(init: InitInfo | null, sec: number) {
  if (!init) return 0.12;
  if (init.stage === "READY") return 1;
  if (init.timeoutSec) return Math.min(0.95, Math.max(0.08, sec / init.timeoutSec));
  if (init.stage === "BOOT") return 0.1 + 0.22 * Math.min(1, sec / 30);
  const total = init.checks.length, ok = init.checks.filter((c) => c.state === "OK" || c.state === "ACTIVE").length;
  return total ? 0.36 + 0.56 * (ok / total) : 0.36 + 0.5 * (1 - Math.exp(-sec / 90));
}

function Ring({ value, sec, reduced }: { value: number; sec: number; reduced: boolean }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <motion.div className="rsRing" animate={reduced ? undefined : { scale: [1, 1.035, 1] }}
      transition={reduced ? undefined : { repeat: Infinity, duration: LOOP.breathe, ease: EASE.inOut }}>
      <svg viewBox="0 0 72 72" width="100%" height="100%" aria-hidden>
        <circle cx={36} cy={36} r={r} className="rsRingTrack" />
        <motion.circle cx={36} cy={36} r={r} className="rsRingArc" strokeDasharray={c} initial={false}
          animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: reduced ? 0 : DUR.slow, ease: EASE.out }}
          transform="rotate(-90 36 36)" />
      </svg>
      <span className="rsRingNum">{sec}<small>dtk</small></span>
    </motion.div>
  );
}

function Steps({ init }: { init: InitInfo | null }) {
  const mapping = init?.mode === "MAPPING";
  const labels = ["Menyalakan sistem", mapping ? "Memeriksa sensor gerak" : "Memeriksa peta & posisi", mapping ? "Siap memetakan" : "Siap melayani"];
  const at = !init || init.stage === "BOOT" ? 0 : init.stage === "CHECK" ? 1 : 2;
  return (
    <ol className="rsSteps">
      {labels.map((l, i) => {
        const st = i < at ? "done" : i === at ? "now" : "next";
        return (
          <li key={l} className={st}>
            <span className="rsDot">
              {st === "done" ? <Icon name="check" size="62%" strokeWidth={3} />
                : st === "now" ? <motion.i animate={{ opacity: [0.35, 1, 0.35] }} transition={{ repeat: Infinity, duration: LOOP.dots * 1.5, ease: EASE.inOut }} /> : <i />}
            </span>
            <span>{l}</span>
          </li>
        );
      })}
    </ol>
  );
}

function CheckRow({ c, i }: { c: InitCheck; i: number }) {
  const t = TONE[c.state] ?? TONE.UNKNOWN;
  return (
    <motion.li className={`chk ${t.cls}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING.soft, delay: STAGGER.base * i }}>
      <span className="chkIcon"><Icon name={CHECK_ICON[c.id] ?? "circle"} size="60%" /></span>
      <span className="chkLabel">{c.label}</span>
      <motion.span className="chkState" key={c.state} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DUR.base }}>
        {t.cls === "ok" && <Icon name="check" size="1em" strokeWidth={3} />} {t.label}
      </motion.span>
    </motion.li>
  );
}

export function RobotStatus({ hmi, reduced = false }: { hmi: HmiState; reduced?: boolean }) {
  const s = hmi.state;
  const show = s === "BOOTING" || s === "ERROR" || s === "LOW_BATTERY" || s === "STUCK";
  const init = hmi.init;
  const sec = useElapsed(init, s === "BOOTING");
  const mapping = init?.mode === "MAPPING";
  const content = (() => {
    switch (s) {
      case "BOOTING": return {
        tone: "boot", icon: "power" as IconName,
        eyebrow: `Persiapan sistem${init?.mode ? ` · ${mapping ? "Mode pemetaan" : "Mode navigasi"}` : ""}`,
        title: "Robot sedang bersiap",
        text: mapping ? "Mohon tunggu sebentar. Robot menyiapkan sensornya untuk memetakan ruangan." : "Mohon tunggu sebentar. Robot memeriksa peta, posisi, dan sensornya.",
      };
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
        text: "Ada yang menghalangi robot. Robot akan melanjutkan setelah jalannya terbuka.",
      };
    }
  })();
  const tech = s === "ERROR" ? hmi.error : s === "BOOTING" ? init?.message : null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={s} className={`robotStatus ${content.tone}`} initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20 }} transition={SPRING.soft} role="status" aria-live="polite">
          <div className="rsHead">
            {s === "BOOTING" ? <Ring value={progressOf(init, sec)} sec={sec} reduced={reduced} /> : (
              <motion.span className="rsBadge" animate={reduced ? undefined : { scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: LOOP.breathe, ease: EASE.inOut }}>
                <Icon name={content.icon} size="52%" strokeWidth={2.4} />
              </motion.span>
            )}
            <div>
              <p className="rsEyebrow">{content.eyebrow}</p>
              <h2>{content.title}</h2>
            </div>
          </div>
          <p className="rsText">{content.text}</p>
          {s === "BOOTING" && (
            <>
              <Steps init={init} />
              {init && init.checks.length > 0 && <ul className="rsChecks">{init.checks.map((c, i) => <CheckRow key={c.id} c={c} i={i} />)}</ul>}
            </>
          )}
          {tech && <p className="rsTech">{tech}</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
