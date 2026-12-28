import { ROBOT_NAME } from "../link/presence";
import { lazy, Suspense, useEffect, useState } from "react";
import { Icon } from "../ui/Icon";
import { EMPTY } from "../ui/empty";
import { LOW_BATTERY_PCT, STATE_LABELS } from "../states/machine";
import { COMPARTMENTS_PER_TRAY, TRAY_COUNT, placementText } from "../meds/types";
import { isNative } from "../native";
import { TRANSPORT_LABEL } from "../link/config";
import { Note, Panel } from "./controls";
import type { SettingsCtx } from "./context";

const TrayModel = lazy(() => import("../world3d/TrayModel"));

/**
 * Halaman Robot, Peta, Tray, Tentang — padanan Basic/Map/Tray/About di pengaturan tifa-app & nevo-app.
 * Hanya MENAMPILKAN data dari frame robot (baterai, mode, posisi, peta, tray). Perintah peta/gerak tetap lewat
 * web monitoring (OPERATOR + safety gate gateway), bukan dari tablet pasien.
 */
type P = { ctx: SettingsCtx };

const CLOCK = (t: number | null | undefined) => (t ? new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : EMPTY);
const AGO = (t: number | null | undefined, now: number) => {
  if (!t) return "belum ada data";
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 60 ? `${s} dtk lalu` : s < 3600 ? `${Math.floor(s / 60)} mnt lalu` : `${Math.floor(s / 3600)} jam lalu`;
};
const MODE_LABEL = (m: string | null) => (!m ? EMPTY : /mapping/i.test(m) ? "Pemetaan (mapping)" : /nav|idle/i.test(m) ? "Navigasi" : m);
const CHECK_TONE = (state: string) => (state === "OK" ? "ok" : /FAIL|ERROR|TIMEOUT/.test(state) ? "bad" : "warn");

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function BatteryGauge({ pct }: { pct: number | null }) {
  const tone = pct === null ? "none" : pct > 60 ? "ok" : pct > LOW_BATTERY_PCT ? "warn" : "bad";
  return (
    <div className="nvBatt" data-tone={tone} role="meter" aria-label="Baterai robot" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
      <div className="nvBattBody"><div className="nvBattFill" style={{ width: `${pct ?? 0}%` }} /></div>
      <span className="nvBattCap" aria-hidden="true" />
      <span className="nvBattText num">{pct === null ? "?" : `${Math.round(pct)}%`}</span>
    </div>
  );
}

export function RobotPage({ ctx }: P) {
  const { hmi } = ctx;
  const s = hmi.hmi, t = hmi.telemetry;
  const now = useNow();
  const pct = t.battery ?? s.battery;
  const live = hmi.robotOnline || hmi.cfg.transport === "sim";
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel icon="battery" tone={pct !== null && pct <= LOW_BATTERY_PCT ? "red" : "teal"} title="Baterai" desc="Dari frame BATTERY/POSITION robot. Nilai terakhir tetap tampil saat tablet dinyalakan ulang.">
            <BatteryGauge pct={pct} />
            <dl className="nvKV" style={{ marginTop: 14 }}>
              <dt>Tegangan</dt><dd className="num">{t.voltage !== null ? `${t.voltage.toFixed(2)} V` : EMPTY}</dd>
              <dt>Mengisi daya</dt><dd>{t.charging === null ? EMPTY : t.charging ? "Ya" : "Tidak"}</dd>
              <dt>Diperbarui</dt><dd>{AGO(t.batteryAt, now)}</dd>
              <dt>Batas rendah</dt><dd className="num">{LOW_BATTERY_PCT}% (layar "Baterai rendah")</dd>
            </dl>
            {pct !== null && !live && <Note icon="info">Nilai terakhir yang tersimpan. {ROBOT_NAME} sedang tidak tersambung.</Note>}
            {pct === null && <Note icon="info">Robot belum mengirim data baterai. Robot asli mengirim tiap ±60 detik.</Note>}
          </Panel>
          <Panel icon="activity" title="Kesiapan sistem" desc="Hasil cek diagnostic_node robot saat menyala atau restart.">
            {s.init ? (
              <>
                <dl className="nvKV">
                  <dt>Status</dt><dd>{s.init.status}</dd>
                  {s.init.mode && <><dt>Mode</dt><dd>{s.init.mode}</dd></>}
                  {s.init.message && <><dt>Pesan</dt><dd>{s.init.message}</dd></>}
                </dl>
                {s.init.checks.length > 0 && (
                  <ul className="nvChecks">
                    {s.init.checks.map((c) => (
                      <li key={c.id}><span className="nvPill" data-tone={CHECK_TONE(c.state)}><Icon name={c.state === "OK" ? "check" : "circle"} />{c.label}</span></li>
                    ))}
                  </ul>
                )}
              </>
            ) : <div className="nvEmpty">Belum ada laporan INIT dari robot.</div>}
          </Panel>
        </div>
        <div className="nvCol">
          <Panel icon="robot" title="Status robot">
            <dl className="nvKV">
              <dt>Robot</dt><dd>{ROBOT_NAME}</dd>
              <dt>Keadaan</dt><dd>{live ? STATE_LABELS[s.state] : "Belum tersambung"}</dd>
              <dt>Mode</dt><dd>{MODE_LABEL(t.mode)}</dd>
              <dt>Tujuan</dt><dd className="num">{s.sequence ?? EMPTY}</dd>
              <dt>Galat</dt><dd>{s.error ?? "tidak ada"}</dd>
              <dt>Frame terakhir</dt><dd>{AGO(t.lastFrameAt, now)}</dd>
            </dl>
          </Panel>
          <Panel icon="pin" title="Posisi" desc="Pose dari frame POSITION robot.">
            <dl className="nvKV">
              <dt>x, y</dt><dd className="num">{t.pose ? `${t.pose.x.toFixed(2)} m, ${t.pose.y.toFixed(2)} m` : EMPTY}</dd>
              <dt>Arah</dt><dd className="num">{t.pose ? `${Math.round((t.pose.yaw * 180) / Math.PI)}°` : EMPTY}</dd>
              <dt>Waktu</dt><dd>{CLOCK(t.pose?.at)}</dd>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** Jejak posisi robot (skala otomatis) — pengganti pratinjau peta karena tablet tidak memegang file peta. */
function Trail({ trail, pose }: { trail: { x: number; y: number }[]; pose: { x: number; y: number; yaw: number } | null }) {
  const pts = pose ? [...trail, pose] : trail;
  if (!pts.length) return <div className="nvEmpty">Belum ada posisi robot.</div>;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs, 0), maxX = Math.max(...xs, 0), minY = Math.min(...ys, 0), maxY = Math.max(...ys, 0);
  const span = Math.max(maxX - minX, maxY - minY, 2);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const S = 260, pad = 22, k = (S - pad * 2) / span;
  const px = (x: number) => S / 2 + (x - cx) * k;
  const py = (y: number) => S / 2 - (y - cy) * k; // y peta ke atas
  const path = trail.map((p, i) => `${i ? "L" : "M"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ");
  const step = span > 20 ? 5 : span > 8 ? 2 : 1;
  const grid = (c: number) => { const out: number[] = []; for (let v = Math.floor((c - span) / step) * step; v <= c + span; v += step) out.push(v); return out; };
  return (
    <svg className="nvTrail" viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Jejak posisi robot">
      {grid(cx).map((v) => <line key={`x${v}`} x1={px(v)} x2={px(v)} y1={0} y2={S} className="g" />)}
      {grid(cy).map((v) => <line key={`y${v}`} y1={py(v)} y2={py(v)} x1={0} x2={S} className="g" />)}
      <circle cx={px(0)} cy={py(0)} r={4} className="o" />
      {trail.length > 1 && <path d={path} className="p" />}
      {pose && (
        <g transform={`translate(${px(pose.x)},${py(pose.y)}) rotate(${(-pose.yaw * 180) / Math.PI})`}>
          <circle r={9} className="r" />
          <path d="M-3,-5 L7,0 L-3,5 Z" className="a" />
        </g>
      )}
    </svg>
  );
}

export function MapPage({ ctx }: P) {
  const t = ctx.hmi.telemetry;
  const now = useNow();
  const mapTone = !t.map ? undefined : t.map.status === "SUCCESS" ? "ok" : /LOADING|DIPILIH|RECEIVED/.test(t.map.status) ? "warn" : "bad";
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel icon="map" title="Jejak posisi" desc={`Lingkaran kecil = asal peta (0,0); garis = ${t.trail.length} posisi terakhir; kisi tiap 1–5 m.`}>
            <Trail trail={t.trail} pose={t.pose} />
          </Panel>
        </div>
        <div className="nvCol">
          <Panel icon="map" tone="teal" title="Peta aktif" desc="Dibaca dari ACK MAP_SELECTED robot.">
            <dl className="nvKV">
              <dt>Peta</dt><dd className="num">{t.map?.id != null ? `#${t.map.id}` : t.map ? "dimuat (ID tidak dikirim robot)" : EMPTY}</dd>
              <dt>Status</dt><dd>{t.map ? <span className="nvPill" data-tone={mapTone}>{t.map.status || EMPTY}</span> : EMPTY}</dd>
              <dt>Diperbarui</dt><dd>{t.map ? AGO(t.map.at, now) : EMPTY}</dd>
              <dt>Mode robot</dt><dd>{MODE_LABEL(t.mode)}</dd>
            </dl>
            <Note icon="info">Ganti peta dari web monitoring: Peta → pilih peta → Kirim ke robot (khusus OPERATOR). Tablet tidak mengirim perintah peta.</Note>
          </Panel>
          <Panel icon="flag" title="Pemetaan" desc="Status SLAM saat robot sedang mapping.">
            {t.mapping ? (
              <dl className="nvKV">
                <dt>Status</dt><dd>{t.mapping.status || EMPTY}</dd>
                <dt>Cakupan</dt><dd className="num">{t.mapping.coverage !== null ? `${Math.round(t.mapping.coverage * 100)}%` : EMPTY}</dd>
                <dt>Diperbarui</dt><dd>{AGO(t.mapping.at, now)}</dd>
              </dl>
            ) : <div className="nvEmpty">Robot tidak sedang mapping.</div>}
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function TrayPage({ ctx }: P) {
  const s = ctx.hmi.hmi;
  const placement = s.brief?.placement ?? null;
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel icon="list" title="Tata letak tray" desc={`${TRAY_COUNT} tray × ${COMPARTMENTS_PER_TRAY} kompartemen. Tray 1 di atas; nomor kompartemen dari kiri ke kanan. Satu pasien = satu kompartemen.`}>
            <div className="nvTray">
              {Array.from({ length: TRAY_COUNT }, (_, tr) => (
                <div key={tr} className="nvTrayRow">
                  <span className="nvTrayName">Tray {tr + 1}<small>{tr === 0 ? "atas" : "bawah"}</small></span>
                  {Array.from({ length: COMPARTMENTS_PER_TRAY }, (_, c) => {
                    const mine = !!placement && placement.tray === tr + 1 && placement.compartment === c + 1;
                    return <span key={c} className="nvTrayCell" data-mine={mine ? "" : undefined}>{c + 1}</span>;
                  })}
                </div>
              ))}
            </div>
          </Panel>
          <Panel icon="list" title="Model 3D tray" desc="Kompartemen pasien berwarna hijau.">
            <Suspense fallback={<div className="nvEmpty">Memuat model…</div>}>
              <TrayModel placement={placement} />
            </Suspense>
          </Panel>
        </div>
        <div className="nvCol">
          <Panel icon="pin" tone="teal" title="Tugas saat ini">
            {placement ? (
              <dl className="nvKV">
                <dt>Kompartemen</dt><dd>{placementText(placement)}</dd>
                <dt>Tujuan</dt><dd className="num">{s.sequence ?? EMPTY}</dd>
                <dt>Jumlah obat</dt><dd className="num">{s.brief?.items.length ?? 0}</dd>
              </dl>
            ) : <div className="nvEmpty">Belum ada data obat (BRIEF) untuk tujuan ini.</div>}
          </Panel>
          <Note icon="info">Pembagian kompartemen ditentukan di web (Misi). Tablet hanya menampilkan; robot belum punya sensor tray.</Note>
        </div>
      </div>
    </div>
  );
}

export function AboutPage({ ctx }: P) {
  const { hmi } = ctx;
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel icon="info" tone="teal" title="Tentang">
            <dl className="nvKV">
              <dt>Aplikasi</dt><dd>HMI NEVO, robot pengantar obat</dd>
              <dt>Versi</dt><dd className="num">{ctx.version}</dd>
              <dt>Platform</dt><dd>{isNative() ? "APK Android" : "Browser"}</dd>
              <dt>Layar</dt><dd className="num">{typeof window !== "undefined" ? `${window.innerWidth} × ${window.innerHeight}` : EMPTY}</dd>
            </dl>
          </Panel>
        </div>
        <div className="nvCol">
          <Panel icon="robot" title="Identitas">
            <dl className="nvKV">
              <dt>Robot ID</dt><dd className="mono">{hmi.cfg.robotId || EMPTY}</dd>
              <dt>UI ID</dt><dd className="mono">{hmi.cfg.uiId || EMPTY}</dd>
              <dt>Jalur</dt><dd>{TRANSPORT_LABEL[hmi.cfg.transport]}</dd>
              <dt>Pairing</dt><dd>{hmi.paired ? "Terpasang (token perangkat tersimpan)" : "Belum dipasangkan"}</dd>
              <dt>Instance</dt><dd className="mono">{hmi.instanceId ?? "…"}</dd>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}
