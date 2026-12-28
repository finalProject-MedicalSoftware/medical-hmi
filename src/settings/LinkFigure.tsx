import { useEffect, useMemo, useRef, useState } from "react";
import type { Flat, SolidPaths } from "./iso/iso-kit";
import { pathOf } from "./iso/iso-kit";
import { buildBench, PIN_H, PIN_US } from "./iso/linkBench";
import type { LinkStatus, Transport } from "../link/robotLink";
import "./iso/iso.css";

/**
 * Gbr. 1 — meja uji sambungan. Benda nyata sebagai penjelasan (skill anatomy):
 * tablet HMI di cradle → gateway medical-ws (kunci 6 pin = kode pairing 6 digit) → robot NEVO.
 * Pin tidak sejajar = belum dipasangkan; sejajar + batang menyala = sesi aktif; kunci kedua di slot = UI ID dipakai
 * perangkat lain; pin jatuh = dicabut. Jalur lokal/USB memintas gateway (gateway meredup).
 * Tinggi pin hanyalah gambaran, bukan kode sebenarnya.
 */

export type Tone = "idle" | "busy" | "warn" | "ok" | "bad";
export function toneOf(status: LinkStatus): Tone {
  switch (status) {
    case "session": return "ok";
    case "connecting": case "open": case "pairing": case "retrying": return "busy";
    case "unpaired": case "duplicate": return "warn";
    case "replaced": case "revoked": case "failed": case "error": return "bad";
    default: return "idle";
  }
}

/** Label pendek status sambungan (chip header, Diagnostik). */
export const LINK_LABEL: Record<LinkStatus, string> = {
  off: "Tidak tersambung", connecting: "Menyambung", open: "Menyiapkan sesi", session: "Tersambung", unpaired: "Belum dipasangkan",
  pairing: "Memasangkan", duplicate: "UI ID dipakai", retrying: "Mencoba lagi", replaced: "Sesi diambil alih", revoked: "Dicabut", failed: "Gagal", error: "Galat",
};

const SCRAMBLE = [0.55, 0.85, 0.35, 0.95, 0.5, 0.7]; // susunan acak tetap (gambaran), bukan kode

export function Solid({ paths, tone = "hi", lit, className }: { paths: SolidPaths; tone?: string; lit?: boolean; className?: string }) {
  return (
    <g className={className ? `iso-solid ${className}` : "iso-solid"} data-lit={lit ? "" : undefined}>
      <path className="iso-fill" d={paths.fill} />
      {paths.shades.map((d, i) => (d ? <path key={i} className="iso-shade" data-shade={i} d={d} /> : null))}
      <path className="iso-top" d={paths.top} />
      {paths.crease ? <path className="iso-line iso-crease" data-tone="faint" d={paths.crease} /> : null}
      {paths.bevel ? <path className="iso-line iso-bevel" data-tone="faint" d={paths.bevel} /> : null}
      <path className="iso-line iso-edge" data-tone={tone} d={paths.outline} />
    </g>
  );
}
const Ln = ({ d, tone = "lo", flow, dashed, free, className }: { d: string; tone?: string; flow?: boolean; dashed?: boolean; free?: boolean; className?: string }) =>
  d ? <path className={className ? `iso-line ${className}` : "iso-line"} data-tone={tone} data-flow={flow ? "" : undefined} data-dashed={dashed ? "" : undefined} data-free={free ? "" : undefined} d={d} /> : null;
const Dot = ({ at, r = 1.3, className }: { at: Flat; r?: number; className?: string }) => <circle className={className ?? "lb-dot"} cx={at[0]} cy={at[1]} r={r} />;

type Part = "tablet" | "gateway" | "robot" | "link";

export interface LinkFigureProps {
  transport: Transport;
  status: LinkStatus;
  /** robot terlihat tersambung; sesi gateway saja tidak cukup */
  robotOnline: boolean;
  paired: boolean;
  /** baris info per bagian untuk readout (sudah disamarkan oleh pemanggil) */
  info: Record<Part, string>;
  /** kalimat status utama (besar, di bawah figur) */
  summary: string;
  /** penjelasan singkat di bawah kalimat status */
  body?: string;
}

export function LinkFigure({ transport, status, robotOnline, paired, info, summary, body }: LinkFigureProps) {
  const B = useMemo(() => buildBench(640, 292), []);
  const tone = status === "session" && !robotOnline ? "warn" : toneOf(status);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // tinggi pin: sejajar bila tablet sudah dipasangkan (kecuali dicabut), jatuh bila dicabut, acak bila belum
  const target = useMemo(() => {
    if (transport !== "gateway") return PIN_US.map(() => PIN_H);
    if (status === "revoked") return PIN_US.map(() => 0.6);
    if (status === "pairing") return PIN_US.map(() => PIN_H);
    return paired ? PIN_US.map(() => PIN_H) : SCRAMBLE.map((f) => 2 + f * 11);
  }, [transport, status, paired]);
  const [heights, setHeights] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (reduced) { cur.current = target; setHeights(target); return; }
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // tiap pin mengikuti dengan jeda bertingkat: kunci "membaca" kode dari kiri ke kanan
      let moving = false;
      cur.current = cur.current.map((h, i) => {
        const k = 1 - Math.exp(-dt / (0.16 + i * 0.05));
        const n = h + (target[i] - h) * k;
        if (Math.abs(target[i] - n) > 0.05) moving = true; else return target[i];
        return n;
      });
      setHeights(cur.current);
      if (moving) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);

  const [focus, setFocus] = useState<Part | null>(null);
  const aligned = heights.every((h) => Math.abs(h - PIN_H) < 0.3);
  const barDown = transport === "gateway" && status === "session" && aligned;
  const viaGateway = transport === "gateway";
  const live = tone === "ok";
  const linkFlow = tone === "ok" || tone === "busy";
  const hover = (p: Part) => ({
    tabIndex: 0, role: "button" as const, "aria-label": info[p],
    onMouseEnter: () => setFocus(p), onMouseLeave: () => setFocus(null), onFocus: () => setFocus(p), onBlur: () => setFocus(null),
    onClick: () => setFocus((f) => (f === p ? null : p)),
    onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFocus((f) => (f === p ? null : p)); } },
    "data-focus": focus === p ? "" : undefined, className: "lb-part",
  });

  const lampOf = (on: boolean, t: Tone) => (on ? t : "idle");
  const gateLampStates: Tone[] = [
    viaGateway && status !== "off" ? "ok" : "idle",
    lampOf(viaGateway && ["open", "session", "unpaired", "pairing", "duplicate"].includes(status), status === "duplicate" ? "warn" : "ok"),
    lampOf(viaGateway && status === "session", "ok"),
  ];

  return (
    <figure className="lbCard iso" data-theme="light" data-tone={transport === "sim" ? "idle" : tone} data-transport={transport}>
      <div className="lbHead"><span className="lbTitle">Jalur sambungan</span><span className="lbHint">Ketuk bagian untuk rinciannya</span></div>
      <svg className="iso-svg lbSvg" viewBox={`0 0 ${B.width} ${B.height}`} role="img"
        aria-label={`Meja uji sambungan: tablet, gateway medical-ws, dan robot NEVO. ${summary}`}>
        <path className="iso-halo" d={B.halo} />
        {B.feet.slice(0, 2).map((f, i) => <Solid key={i} paths={f} tone="mid" />)}
        <Solid paths={B.bench} tone="mid" />
        {B.feet.slice(2).map((f, i) => <Solid key={i} paths={f} tone="mid" />)}
        <Ln d={B.benchLines.groove} tone="faint" />
        <Ln d={B.benchLines.ruler} tone="lo" />
        <Ln d={B.benchLines.rulerMajor} tone="mid" />
        <path className="iso-line lb-plate" data-tone="lo" d={B.benchLines.label} />
        <Ln d={B.benchLines.labelRules} tone="lo" free />
        {B.benchLines.screws.map((s, i) => <Dot key={i} at={s} r={0.9} />)}

        {/* kabel USB (di alur depan bangku): menyala hanya pada jalur USB */}
        <g className="lb-usb" data-on={transport === "usb" ? "" : undefined}>
          <path className="iso-line lb-cable" d={pathOf([B.usbCable.from, ...B.usbCable.via, B.usbCable.to])} />
          {transport === "usb" && linkFlow ? <path className="iso-line lb-cableFlow" data-flow="" d={pathOf([B.usbCable.from, ...B.usbCable.via, B.usbCable.to])} /> : null}
          <Dot at={B.usbCable.from} r={1.4} className="lb-plug" /><Dot at={B.usbCable.to} r={1.4} className="lb-plug" />
        </g>

        {/* tablet HMI */}
        <g {...hover("tablet")}>
          <Solid paths={B.cradle} tone="mid" />
          <Solid paths={B.thumb} tone="mid" />
          <Ln d={B.thumbKnurl} tone="lo" />
          <Solid paths={B.tablet} tone="hi" />
          <path className="lb-screen" d={B.screen} />
          {B.screenEyes.map((e, i) => <path key={i} className="lb-eye lb-tabletEye" data-on={tone === "ok" ? "" : undefined} d={e} />)}
          <Solid paths={B.tabletLamp} tone="mid" className="lb-lamp" />
          <Solid paths={B.cradleLip} tone="mid" />
          <path className="iso-line lb-port" data-tone="mid" d={B.usbPort} />
          <Solid paths={B.puck} tone="mid" />
          <Solid paths={B.antennaT} tone="mid" />
          <Dot at={B.tipT} r={1.6} className="lb-tip" />
        </g>

        {/* gateway medical-ws */}
        <g {...hover("gateway")} data-dim={viaGateway ? undefined : ""}>
          <Solid paths={B.gate} tone="hi" />
          <Solid paths={B.antennaG1} tone="mid" />
          <Solid paths={B.antennaG2} tone="mid" />
          <path className="iso-line" data-tone="lo" d={B.gatePanel} />
          <path className="iso-line lb-vents" data-tone="lo" d={B.gateVents} />
          {B.gateLamps.map((d, i) => <path key={i} className="lb-led" data-state={gateLampStates[i]} d={d} />)}
          <Ln d={B.lockLabel} tone="lo" free />
          <Solid paths={B.lock} tone="hi" />
          <path className="iso-line" data-tone="mid" d={B.keySlot} />
          {heights.map((h, i) => <Solid key={i} paths={B.pin(i, h)} tone={aligned && viaGateway && status === "session" ? "hi" : "mid"} className="lb-pin" />)}
          <g transform={B.barLift(barDown ? 0 : 7)} className="lb-bar" data-on={barDown ? "" : undefined}>
            <Solid paths={B.bar} tone={barDown ? "lit" : "mid"} lit={barDown} />
          </g>
          {status === "duplicate" ? <Solid paths={B.dupKey} tone="hi" className="lb-dup" /> : null}
          <Dot at={B.tipG1} r={1.6} className="lb-tip" /><Dot at={B.tipG2} r={1.6} className="lb-tip" />
        </g>

        {/* robot NEVO */}
        <g {...hover("robot")}>
          <Solid paths={B.robotBase} tone="hi" />
          <Ln d={B.bumper} tone="lo" />
          <path className="iso-line lb-ledband" data-state={live ? "ok" : tone === "bad" ? "bad" : "idle"} d={B.ledBand} />
          <path className="iso-line lb-port" data-tone="mid" d={B.robotPort} />
          <Solid paths={B.estop} tone="mid" />
          <Solid paths={B.estopCap} tone="mid" className="lb-estop" />
          <Solid paths={B.column} tone="mid" />
          <Solid paths={B.tray} tone="hi" />
          <Ln d={B.trayLip} tone="lo" />
          <Solid paths={B.neck} tone="mid" />
          <Solid paths={B.head} tone="hi" />
          <path className="lb-screen" d={B.headScreen} />
          {B.headEyes.map((e, i) => <path key={i} className="lb-eye lb-robotEye" data-on={live ? "" : undefined} d={e} />)}
          <Solid paths={B.medBox} tone="hi" />
          <path className="iso-line lb-cross" d={B.medCross} />
          <Solid paths={B.antennaR} tone="mid" />
          <Dot at={B.tipR} r={1.6} className="lb-tip" />
        </g>

        {/* jalur radio: digambar terakhir (di udara, di depan semua benda) */}
        <g {...hover("link")}>
          {viaGateway ? (
            <>
              <path className="iso-line lb-radio" data-state={status === "off" ? "idle" : tone} data-flow={linkFlow ? "" : undefined} d={B.arcs.tabletGate} />
              <path className="iso-line lb-radio" data-state={live ? "ok" : "idle"} data-flow={live ? "" : undefined} d={B.arcs.gateRobot} />
            </>
          ) : transport === "local" ? (
            <path className="iso-line lb-radio" data-state={tone} data-flow={linkFlow ? "" : undefined} d={B.arcs.tabletRobot} />
          ) : null}
        </g>
      </svg>
      <div className="lbFoot" aria-live="polite">
        <span className="lbDot" aria-hidden="true" />
        <div>
          <p className="lbStatus">{focus ? info[focus] : summary}</p>
          {!focus && body && <p className="lbBody">{body}</p>}
        </div>
      </div>
    </figure>
  );
}
