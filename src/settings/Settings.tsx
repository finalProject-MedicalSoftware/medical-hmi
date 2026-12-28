import { useEffect, useState } from "react";
import { Icon, type IconName } from "../ui/Icon";
import { EMPTY } from "../ui/empty";
import { LOW_BATTERY_PCT, STATE_LABELS } from "../states/machine";
import { ConnectionPage } from "./Connection";
import { CallPage, CameraPage, DeveloperPage, DiagnosticsPage, SecurityPage, SoundDisplayPage, UsbPage } from "./Pages";
import { AboutPage, MapPage, RobotPage, TrayPage } from "./RobotPages";
import { ROBOT_NAME } from "../link/presence";
import { LINK_LABEL, toneOf } from "./LinkFigure";
import type { SettingsCtx } from "./context";
import "./settings.css";

/**
 * Pengaturan tablet — struktur seperti pengaturan nevo-app/tifa-app (header brand + rail submenu + halaman),
 * dikembangkan untuk HMI medis. Dibuka dari Mode Perawat (PIN) atau ditambatkan di samping layar (?layout=sidebar).
 */
export type SectionId = "robot" | "map" | "tray" | "connection" | "usb" | "sound" | "camera" | "call" | "security" | "diagnostics" | "developer" | "about";
const ALL_SECTIONS: { id: SectionId; label: string; icon: IconName; group: string }[] = [
  { id: "robot", label: "Robot & baterai", icon: "battery", group: "Robot" },
  { id: "map", label: "Peta & posisi", icon: "map", group: "Robot" },
  { id: "tray", label: "Tray obat", icon: "list", group: "Robot" },
  { id: "connection", label: "Koneksi", icon: "link", group: "Sambungan" },
  { id: "usb", label: "USB", icon: "usb", group: "Sambungan" },
  { id: "sound", label: "Suara & layar", icon: "volume", group: "Pengalaman" },
  { id: "camera", label: "Kamera & gerak", icon: "camera", group: "Pengalaman" },
  { id: "call", label: "Panggilan perawat", icon: "phone", group: "Pengalaman" },
  { id: "security", label: "Keamanan", icon: "lock", group: "Sistem" },
  { id: "diagnostics", label: "Diagnostik", icon: "activity", group: "Sistem" },
  { id: "developer", label: "Pengembang", icon: "wrench", group: "Sistem" },
  { id: "about", label: "Tentang", icon: "info", group: "Sistem" },
];
// Produksi: submenu Pengembang (demo, gelang contoh, data seed) tidak tersedia di tablet.
const SECTIONS = ALL_SECTIONS.filter((s) => import.meta.env.DEV || s.id !== "developer");
const KEY = "nevo-hmi-settings-tab";


function NevoMark() {
  // kepala robot NEVO tanpa ubin, dari ikon aplikasi "Kepala menyapa" (nevo-head.png, 256×174)
  return <img src={`${import.meta.env.BASE_URL}brand/nevo-head.png`} alt="" width={48} height={33} style={{ objectFit: "contain" }} />;
}

export function Settings({ ctx, onClose, docked = false, initial }: { ctx: SettingsCtx; onClose?: () => void; docked?: boolean; initial?: SectionId }) {
  const [tab, setTabState] = useState<SectionId>(() => {
    if (initial) return initial;
    try { const v = localStorage.getItem(KEY) as SectionId | null; return v && SECTIONS.some((s) => s.id === v) ? v : "connection"; } catch { return "connection"; }
  });
  const setTab = (t: SectionId) => { setTabState(t); try { localStorage.setItem(KEY, t); } catch { /* abaikan */ } };
  const { info, cfg } = ctx.hmi;
  const robotOnline = ctx.hmi.robotOnline;
  const linkTone = cfg.transport === "sim" ? "idle" : info.status === "session" && !robotOnline ? "warn" : toneOf(info.status);
  const battery = robotOnline || cfg.transport === "sim" ? ctx.hmi.telemetry.battery ?? ctx.hmi.hmi.battery : null; // nilai tersimpan bukan baterai saat ini
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => { document.querySelector(".nvTab[aria-current='page']")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [tab]);

  const page = (() => {
    switch (tab) {
      case "robot": return <RobotPage ctx={ctx} />;
      case "map": return <MapPage ctx={ctx} />;
      case "tray": return <TrayPage ctx={ctx} />;
      case "about": return <AboutPage ctx={ctx} />;
      case "connection": return <ConnectionPage ctx={ctx} />;
      case "usb": return <UsbPage ctx={ctx} />;
      case "sound": return <SoundDisplayPage ctx={ctx} />;
      case "camera": return <CameraPage ctx={ctx} />;
      case "call": return <CallPage ctx={ctx} />;
      case "security": return <SecurityPage ctx={ctx} />;
      case "diagnostics": return <DiagnosticsPage ctx={ctx} />;
      case "developer": return import.meta.env.DEV ? <DeveloperPage ctx={ctx} /> : null;
    }
  })();

  return (
    <div className="nv nvShell" data-docked={docked ? "" : undefined} role={docked ? undefined : "dialog"} aria-modal={docked ? undefined : true} aria-label="Pengaturan tablet">
      <header className="nvTop">
        <div className="nvBrand">
          <span className="nvMark"><NevoMark /></span>
          <span className="nvBrandName">NEVO</span>
          <span className="nvSep" aria-hidden="true" />
          <h1 className="nvTitle">Pengaturan</h1>
        </div>
        <div className="nvTopRight">
          <span className="nvChip" data-state={linkTone} role="status" title="Status sambungan"><span className="nvDot" />{cfg.transport === "sim" ? "Mode simulasi" : info.status === "session" && !robotOnline ? "Robot belum tersambung" : LINK_LABEL[info.status]}</span>
          <span className="nvChip"><Icon name="robot" />{ROBOT_NAME} · {robotOnline || cfg.transport === "sim" ? STATE_LABELS[ctx.hmi.hmi.state] : "Tidak aktif"}</span>
          {(() => { const b = battery; return <span className="nvChip" data-state={b === null ? "idle" : b <= LOW_BATTERY_PCT ? "bad" : b <= 40 ? "warn" : "ok"} title="Baterai robot"><Icon name="battery" />{b === null ? EMPTY : `${Math.round(b)}%`}</span>; })()}
          {onClose && <button type="button" className="nvClose" onClick={onClose}>Tutup <Icon name="close" /></button>}
        </div>
      </header>
      <nav className="nvRail" aria-label="Submenu pengaturan">
        {SECTIONS.map((s, i) => {
          const gapBefore = i > 0 && SECTIONS[i - 1].group !== s.group;
          const badge = s.id === "connection" && (linkTone === "warn" || linkTone === "bad") ? linkTone : s.id === "sound" && !ctx.voice.clips ? "warn"
            : s.id === "robot" && battery !== null && battery <= LOW_BATTERY_PCT ? "bad" : null;
          return (
            <span key={s.id} style={{ display: "contents" }}>
              {gapBefore && <span className="nvTabGap" aria-hidden="true" />}
              <button type="button" className="nvTab" aria-current={tab === s.id ? "page" : undefined} onClick={() => setTab(s.id)}>
                <Icon name={s.icon} />{s.label}{badge && <span className="nvBadge" data-tone={badge} aria-label="perlu perhatian" />}
              </button>
            </span>
          );
        })}
      </nav>
      <main className="nvMain" key={tab}>{page}</main>
    </div>
  );
}
