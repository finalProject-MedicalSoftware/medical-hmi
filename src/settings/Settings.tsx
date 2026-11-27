import { useEffect, useState } from "react";
import { Icon, type IconName } from "../ui/Icon";
import { STATE_LABELS } from "../states/machine";
import { ConnectionPage } from "./Connection";
import { CallPage, CameraPage, DeveloperPage, DiagnosticsPage, SecurityPage, SoundDisplayPage, UsbPage } from "./Pages";
import { LINK_LABEL, toneOf } from "./LinkFigure";
import type { SettingsCtx } from "./context";
import "./settings.css";

/**
 * Pengaturan tablet — struktur seperti pengaturan nevo-app/tifa-app (header brand + rail submenu + halaman),
 * dikembangkan untuk HMI medis. Dibuka dari Mode Perawat (PIN) atau ditambatkan di samping layar (?layout=sidebar).
 */
export type SectionId = "connection" | "usb" | "sound" | "camera" | "call" | "security" | "diagnostics" | "developer";
const SECTIONS: { id: SectionId; label: string; icon: IconName; group: string }[] = [
  { id: "connection", label: "Koneksi", icon: "link", group: "Sambungan" },
  { id: "usb", label: "USB", icon: "usb", group: "Sambungan" },
  { id: "sound", label: "Suara & layar", icon: "volume", group: "Pengalaman" },
  { id: "camera", label: "Kamera & gerak", icon: "camera", group: "Pengalaman" },
  { id: "call", label: "Panggilan dokter", icon: "stethoscope", group: "Pengalaman" },
  { id: "security", label: "Keamanan", icon: "lock", group: "Sistem" },
  { id: "diagnostics", label: "Diagnostik", icon: "activity", group: "Sistem" },
  { id: "developer", label: "Pengembang", icon: "wrench", group: "Sistem" },
];
const KEY = "nevo-hmi-settings-tab";
const GROUP_ICON: Record<string, IconName> = { Sambungan: "link", Pengalaman: "sparkle", Sistem: "shield" };


function NevoMark() {
  // tanda NEVO: kepala robot (layar) dengan dua mata — digambar sendiri, bukan logo nevo-app
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="4" y="8" width="24" height="17" rx="6" fill="currentColor" opacity="0.14" />
      <rect x="4" y="8" width="24" height="17" rx="6" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <rect x="10" y="13.5" width="4" height="6" rx="2" fill="currentColor" />
      <rect x="18" y="13.5" width="4" height="6" rx="2" fill="currentColor" />
      <path d="M16 8V4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="3.6" r="1.6" fill="#0ea5a6" />
    </svg>
  );
}

export function Settings({ ctx, onClose, docked = false, initial }: { ctx: SettingsCtx; onClose?: () => void; docked?: boolean; initial?: SectionId }) {
  const [tab, setTabState] = useState<SectionId>(() => {
    if (initial) return initial;
    try { const v = localStorage.getItem(KEY) as SectionId | null; return v && SECTIONS.some((s) => s.id === v) ? v : "connection"; } catch { return "connection"; }
  });
  const setTab = (t: SectionId) => { setTabState(t); try { localStorage.setItem(KEY, t); } catch { /* abaikan */ } };
  const cur = SECTIONS.find((s) => s.id === tab)!;
  const { info, cfg } = ctx.hmi;
  const linkTone = cfg.transport === "sim" ? "idle" : toneOf(info.status);
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => { document.querySelector(".nvTab[aria-current='page']")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [tab]);

  const page = (() => {
    switch (tab) {
      case "connection": return <ConnectionPage ctx={ctx} />;
      case "usb": return <UsbPage ctx={ctx} />;
      case "sound": return <SoundDisplayPage ctx={ctx} />;
      case "camera": return <CameraPage ctx={ctx} />;
      case "call": return <CallPage ctx={ctx} />;
      case "security": return <SecurityPage ctx={ctx} />;
      case "diagnostics": return <DiagnosticsPage ctx={ctx} />;
      case "developer": return <DeveloperPage ctx={ctx} />;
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
          <span className="nvChip" data-tone="teal"><Icon name={GROUP_ICON[cur.group]} />{cur.group}</span>
          <span className="nvChip" data-state={linkTone} role="status" title="Status sambungan"><span className="nvDot" />{cfg.transport === "sim" ? "Mode simulasi" : LINK_LABEL[info.status]}</span>
          <span className="nvChip"><Icon name="robot" />{cfg.robotId || "Robot —"} · {STATE_LABELS[ctx.hmi.hmi.state]}</span>
          {onClose && <button type="button" className="nvClose" onClick={onClose}>Tutup <Icon name="close" /></button>}
        </div>
      </header>
      <nav className="nvRail" aria-label="Submenu pengaturan">
        {SECTIONS.map((s, i) => {
          const gapBefore = i > 0 && SECTIONS[i - 1].group !== s.group;
          const badge = s.id === "connection" && (linkTone === "warn" || linkTone === "bad") ? linkTone : s.id === "sound" && !ctx.voice.clips ? "warn" : null;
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
