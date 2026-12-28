import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "../ui/Icon";
import { ROBOT_NAME } from "../link/presence";
import { EMPTY } from "../ui/empty";
import { endpoint, TRANSPORT_LABEL, validate, type LinkConfig, type Transport } from "../link/config";
import type { LinkInfo } from "../link/robotLink";
import { LinkFigure, toneOf, type Tone } from "./LinkFigure";
import { Btn, CodeInput, ConfirmBtn, Field, Note, Panel, useCountdown } from "./controls";
import type { SettingsCtx } from "./context";
import { PairLock } from "./PairLock";
import { notify } from "../ui/notify";

const host = (url: string) => { try { return new URL(url.replace(/^ws/, "http")).host; } catch { return url || EMPTY; } };

const PAIR_ERRORS: Record<string, string> = {
  PAIR_INVALID: "Kode salah atau sudah kedaluwarsa. Minta kode baru ke admin.",
  PAIR_RATE_LIMITED: "Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.",
  TIMEOUT: "Gateway tidak menjawab. Periksa Wi-Fi dan alamat gateway.",
  NOT_GATEWAY: "Pairing hanya untuk jalur Gateway.",
  NOT_READY: "Tablet masih menyiapkan identitasnya. Coba lagi sebentar.",
};

interface StatusText { title: string; body: string; icon: IconName }

/** Kalimat status untuk perawat/teknisi: apa yang terjadi dan apa langkah berikutnya. */
export function describe(info: LinkInfo, cfg: LinkConfig, paired: boolean, secs: number | null, robotOnline: boolean): StatusText {
  const h = host(endpoint(cfg));
  if (cfg.transport === "sim") return { title: "Mode simulasi", body: "Tablet berjalan tanpa robot. Pilih jalur Gateway untuk uji nyata.", icon: "play" };
  const viaGw = cfg.transport === "gateway";
  switch (info.status) {
    case "off": return { title: "Belum tersambung", body: viaGw && !paired ? "Tablet belum dipasangkan. Masukkan kode 6 digit dari admin." : "Tekan Sambungkan untuk mulai.", icon: "power" };
    case "connecting": return { title: `Menyambung ke ${h}…`, body: viaGw ? "Membuka sambungan ke gateway medical-ws." : `Membuka sambungan ke robot ${cfg.robotId}.`, icon: "refresh" };
    case "open": return { title: "Tersambung, menyiapkan sesi", body: "Gateway menerima sambungan; tablet memperkenalkan diri dengan token perangkat.", icon: "refresh" };
    case "session": return viaGw && !robotOnline
      ? { title: `Server tersambung, ${ROBOT_NAME} belum`, body: `${cfg.uiId} sudah masuk ke gateway, tetapi robot ${cfg.robotId} belum menyala atau belum terhubung ke internet.`, icon: "alert" }
      : viaGw ? { title: `${ROBOT_NAME} tersambung`, body: `${cfg.uiId} masuk sebagai ${info.auth === "device" ? "tablet terpasang" : "klien bertoken"}. Frame robot ${cfg.robotId} diteruskan ke layar.`, icon: "check" }
      : { title: `${ROBOT_NAME} tersambung`, body: cfg.transport === "usb" ? "Lewat kabel USB (ADB forward)." : `Langsung ke WS lokal robot di ${h}.`, icon: "check" };
    case "unpaired": return { title: "Tablet belum dipasangkan", body: "Minta kode 6 digit ke admin, lalu ketik di kartu sebelah.", icon: "key" };
    case "pairing": return { title: "Memasangkan tablet…", body: "Menukar kode dengan token perangkat.", icon: "key" };
    case "duplicate": return { title: "UI ID sedang dipakai perangkat lain", body: `${cfg.uiId} masih dipegang koneksi lain. Mencoba lagi${secs !== null ? ` dalam ${secs} dtk` : ""} (percobaan ${info.attempt ?? 1}).`, icon: "swap" };
    case "retrying": return { title: "Sambungan terputus", body: `Mencoba lagi${secs !== null ? ` dalam ${secs} dtk` : ""} (percobaan ${info.attempt ?? 1} dari 20).`, icon: "refresh" };
    case "replaced": return { title: "Sesi diambil alih", body: "Koneksi lain sekarang memegang sesi tablet ini, jadi tablet tidak menyambung ulang sendiri.", icon: "swap" };
    case "revoked": return { title: "Tablet dicabut", body: "Admin mencabut tablet ini atau perangkat lain dipasangkan ke UI ID yang sama. Pasangkan ulang dengan kode baru.", icon: "alert" };
    case "failed": return { title: "Gagal tersambung", body: "Sudah 20 kali mencoba. Periksa Wi-Fi tablet dan alamat, lalu sambung lagi.", icon: "alert" };
    case "error": return info.detail === "UNAUTHORIZED" || info.detail === "INVALID_SI"
      ? { title: "Gateway menolak tablet", body: "Token tidak diterima. Pasangkan ulang tablet ini.", icon: "alert" }
      : { title: "Tidak bisa menyambung", body: info.detail || "Periksa pengaturan di bawah.", icon: "alert" };
    default: return { title: "Belum tersambung", body: "", icon: "power" };
  }
}

const ALL_TRANSPORTS: { id: Transport; icon: IconName; label: string; desc: string }[] = [
  { id: "gateway", icon: "server", label: "Gateway", desc: "Wi-Fi ke medical-ws. Jalur utama dengan token perangkat." },
  { id: "local", icon: "wifi", label: "WS lokal", desc: "Wi-Fi langsung ke robot, tanpa gateway." },
  { id: "usb", icon: "usb", label: "Kabel USB", desc: "ADB forward ke 127.0.0.1 di tablet." },
  { id: "sim", icon: "play", label: "Simulasi", desc: "Tanpa robot, untuk demo dan uji tampilan." },
];
// Produksi: tidak ada mode simulasi (tablet tidak boleh berjalan tanpa robot tanpa disadari).
const TRANSPORTS = ALL_TRANSPORTS.filter((t) => import.meta.env.DEV || t.id !== "sim");

/** Pindai QR pairing {"ws","ui_id","code"} dengan kamera (BarcodeDetector bila tersedia). Tampil di tempat, bukan modal. */
function QrScan({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stream: MediaStream | null = null, raf = 0, alive = true;
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!Detector) { setErr("Perangkat ini belum mendukung pemindai QR bawaan. Ketik kode secara manual."); return; }
    const det = new Detector({ formats: ["qr_code"] });
    void navigator.mediaDevices?.getUserMedia({ video: { facingMode: "user" }, audio: false }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      if (video.current) { video.current.srcObject = s; void video.current.play(); }
      const tick = async () => {
        if (!alive || !video.current) return;
        try { const r = await det.detect(video.current); if (r[0]?.rawValue) { onResult(r[0].rawValue); return; } } catch { /* frame belum siap */ }
        raf = requestAnimationFrame(() => void tick());
      };
      void tick();
    }).catch(() => setErr("Kamera tidak bisa dibuka. Periksa izin kamera, atau matikan Kamera pintar sebentar."));
    return () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onResult]);
  return (
    <div className="nvQr">
      {err ? <Note tone="warn" icon="camera">{err}</Note> : <video ref={video} muted playsInline aria-label="Pratinjau kamera untuk memindai QR pairing" />}
      <Btn kind="quiet" icon="close" onClick={onClose}>Tutup pemindai</Btn>
    </div>
  );
}

export function ConnectionPage({ ctx }: { ctx: SettingsCtx }) {
  const { hmi } = ctx;
  const { cfg, info, paired } = hmi;
  const [draft, setDraft] = useState<LinkConfig>(cfg);
  useEffect(() => setDraft(cfg), [cfg]);
  const [code, setCode] = useState("");
  const [pairErr, setPairErr] = useState<string | null>(null);
  const [pairing, setPairing] = useState(false);
  const [scan, setScan] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => { setDeadline(info.retryInMs ? Date.now() + info.retryInMs : null); }, [info]);
  const secs = useCountdown(deadline);
  const waitingRobot = info.status === "session" && !hmi.robotOnline;
  const tone: Tone = cfg.transport === "sim" ? "idle" : waitingRobot ? "warn" : toneOf(info.status);
  const text = describe(info, cfg, paired, secs, hmi.robotOnline);
  const problems = validate(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(cfg);
  const viaGw = cfg.transport === "gateway";

  const save = (andConnect: boolean) => {
    if (problems.length) return;
    hmi.setCfg(draft);
    if (andConnect) hmi.connect(draft);
    else if (draft.transport === "sim") hmi.disconnect();
    notify.success("Pengaturan koneksi disimpan", draft.transport === "sim" ? "Tablet berjalan tanpa robot." : andConnect ? `Menyambung lewat ${TRANSPORT_LABEL[draft.transport]}.` : undefined);
  };
  const paired_ = () => notify.success("Tablet terpasang", "Token perangkat tersimpan. Tablet masuk sendiri setiap menyala.");
  const doPair = async (c = code) => {
    if (c.length !== 6) return;
    setPairing(true); setPairErr(null);
    const base = dirty ? draft : cfg;
    if (dirty) hmi.setCfg(draft);
    const r = await hmi.pair(c, base);
    setPairing(false);
    if (r.ok) { setCode(""); paired_(); } else setPairErr(PAIR_ERRORS[r.error ?? ""] ?? `Pairing gagal (${r.error}).`);
  };
  const onQr = (raw: string) => {
    setScan(false);
    try {
      const q = JSON.parse(raw) as { ws?: string; ui_id?: string; code?: string };
      if (!q.code || !/^\d{6}$/.test(q.code)) throw new Error("kode");
      const next: LinkConfig = { ...draft, transport: "gateway", gatewayUrl: q.ws ?? draft.gatewayUrl, uiId: q.ui_id ?? draft.uiId };
      setDraft(next); hmi.setCfg(next); setCode(q.code);
      setPairing(true); setPairErr(null);
      void hmi.pair(q.code, next).then((r) => { setPairing(false); if (r.ok) { setCode(""); paired_(); } else setPairErr(PAIR_ERRORS[r.error ?? ""] ?? `Pairing gagal (${r.error}).`); });
    } catch { setPairErr("QR tidak dikenali. Pakai QR dari `npm run pair -- <ui_id> --ws=…` atau ketik kode."); }
  };

  const figInfo = useMemo(() => ({
    tablet: `Tablet ${cfg.uiId || EMPTY} · instance ${hmi.instanceId ? hmi.instanceId.slice(0, 8) : "…"} · token ${paired ? "tersimpan" : "belum ada"}`,
    gateway: viaGw ? `Gateway medical-ws · ${host(cfg.gatewayUrl)} · ${info.status === "session" ? `sesi ${info.auth ?? "aktif"}` : text.title.toLowerCase()}` : "Gateway dilewati pada jalur ini",
    robot: `Robot ${ROBOT_NAME} (${cfg.robotId || EMPTY}) · ${cfg.transport !== "sim" && !hmi.robotOnline ? "belum tersambung" : ctx.hmi.hmi.battery !== null ? `baterai ${ctx.hmi.hmi.battery}%` : "baterai belum dilaporkan"}`,
    link: `${TRANSPORT_LABEL[cfg.transport]} · ${endpoint(cfg) || "alamat belum diisi"}`,
  }), [cfg, hmi.instanceId, paired, viaGw, info, text.title, ctx.hmi.hmi.battery, hmi.robotOnline]);

  const needsPairEarly = viaGw && (!paired || info.status === "unpaired" || info.status === "revoked" || (info.status === "error" && (info.detail === "UNAUTHORIZED" || info.detail === "INVALID_SI")));
  const action: { title: string; body: string } = cfg.transport === "sim" ? { title: "Tidak ada yang perlu disambungkan", body: "Mode simulasi berjalan tanpa robot. Pilih jalur di bawah untuk uji nyata." }
    : needsPairEarly ? { title: "Pasangkan tablet ini", body: `Admin membuat kode 6 digit untuk ${cfg.uiId || "UI ID ini"}; ketik di sini atau pindai QR-nya. Tablet menyimpan kuncinya sendiri dan masuk otomatis setiap menyala.` }
    : waitingRobot ? { title: `Nyalakan ${ROBOT_NAME}`, body: "Tablet tidak perlu diatur lagi. Status berubah sendiri begitu robot menyala dan terhubung ke internet." }
    : info.status === "session" ? { title: "Siap melayani", body: "Tidak perlu tindakan. Tablet menyambung ulang sendiri bila Wi-Fi putus." }
    : info.status === "duplicate" ? { title: "Tunggu, atau ambil alih", body: "Tablet mencoba lagi bertahap, 3 sampai 30 detik." }
    : info.status === "replaced" ? { title: "Sambung lagi bila perlu", body: "Tablet tidak menyambung ulang sendiri agar dua perangkat tidak saling merebut sesi." }
    : info.status === "retrying" || info.status === "connecting" || info.status === "open" || info.status === "pairing" ? { title: "Menyambung otomatis", body: text.body }
    : { title: info.status === "off" ? "Sambungkan tablet" : "Sambung lagi", body: text.body };
  const needsPair = viaGw && (!paired || info.status === "unpaired" || info.status === "revoked" || (info.status === "error" && (info.detail === "UNAUTHORIZED" || info.detail === "INVALID_SI")));

  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <LinkFigure transport={cfg.transport} status={cfg.transport === "sim" ? "off" : info.status} robotOnline={hmi.robotOnline} paired={paired} info={figInfo} summary={text.title} body={text.body} />
          <Panel title="Pilih jalur" desc="Cara tablet menjangkau robot. Perubahan berlaku setelah disimpan.">
            <div className="nvChoices" role="radiogroup" aria-label="Jalur sambungan">
              {TRANSPORTS.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={draft.transport === t.id} className="nvChoice" onClick={() => setDraft({ ...draft, transport: t.id })}>
                  <span className="nvIco"><Icon name={t.icon} /></span>
                  <b>{t.label}</b>
                  <small>{t.desc}</small>
                  <span className="nvTick" aria-hidden="true"><Icon name="check" size={14} strokeWidth={3} /></span>
                </button>
              ))}
            </div>
          </Panel>
          {draft.transport !== "sim" && (
            <Panel title="Alamat & identitas" desc="Nilai awal dari pengaturan pabrik (.env), bisa diubah di sini.">
              <div className="nvList">
                {draft.transport === "gateway" && (
                  <Field label="Alamat gateway (WebSocket)" hint="Contoh: ws://192.168.1.20:8083/ws/v1/deliveries" error={problems.find((p) => p.startsWith("Alamat")) ?? null}>
                    <input className="nvInput" inputMode="url" autoCapitalize="off" spellCheck={false} value={draft.gatewayUrl} aria-invalid={problems.some((p) => p.startsWith("Alamat"))}
                      onChange={(e) => setDraft({ ...draft, gatewayUrl: e.target.value.trim() })} placeholder="ws://IP-gateway:8083/ws/v1/deliveries" />
                  </Field>
                )}
                {draft.transport === "local" && (
                  <Field label="Alamat WS lokal robot" hint="nevo_ws_bridge di robot, contoh ws://192.168.1.30:8765" error={problems.find((p) => p.startsWith("Alamat")) ?? null}>
                    <input className="nvInput" inputMode="url" autoCapitalize="off" spellCheck={false} value={draft.localUrl} aria-invalid={problems.some((p) => p.startsWith("Alamat"))}
                      onChange={(e) => setDraft({ ...draft, localUrl: e.target.value.trim() })} placeholder="ws://IP-robot:8765" />
                  </Field>
                )}
                {draft.transport === "usb" && (
                  <Field label="Port USB di tablet" hint="Tablet membuka ws://127.0.0.1:<port>. Lihat submenu USB untuk perintah adb." error={problems.find((p) => p.startsWith("Port")) ?? null}>
                    <input className="nvInput num" inputMode="numeric" value={draft.usbPort || ""} aria-invalid={problems.some((p) => p.startsWith("Port"))}
                      onChange={(e) => setDraft({ ...draft, usbPort: Number(e.target.value.replace(/\D/g, "").slice(0, 5)) || 0 })} placeholder="12345" />
                  </Field>
                )}
                <div className="nvGrid2">
                  <Field label="Robot ID" hint="Robot yang dilayani tablet ini" error={problems.find((p) => p.startsWith("Robot")) ?? null}>
                    <input className="nvInput" autoCapitalize="characters" spellCheck={false} value={draft.robotId} aria-invalid={problems.some((p) => p.startsWith("Robot"))} onChange={(e) => setDraft({ ...draft, robotId: e.target.value.trim() })} placeholder="TFRB5" />
                  </Field>
                  <Field label="UI ID" hint={draft.transport === "gateway" ? "Identitas tablet di gateway" : "Dikirim bersama frame ke robot"} error={problems.find((p) => p.startsWith("UI")) ?? null}>
                    <input className="nvInput" autoCapitalize="characters" spellCheck={false} value={draft.uiId} aria-invalid={problems.some((p) => p.startsWith("UI"))} onChange={(e) => setDraft({ ...draft, uiId: e.target.value.trim() })} placeholder="TFUI5" />
                  </Field>
                </div>
              </div>
            </Panel>
          )}
        </div>

        <div className="nvCol">
          <section className="nvPanel nvState" data-tone={tone} aria-live="polite">
            <div className="nvStateLine">
              <span className="nvSignal" data-tone={tone}><Icon name={needsPair ? "key" : text.icon} /></span>
              <div><h3>{action.title}</h3><p>{action.body}</p></div>
            </div>
            <div className="nvFacts">
              <div className="nvFact"><span>Robot</span><b>{ROBOT_NAME} ({cfg.robotId || EMPTY})</b></div>
              <div className="nvFact"><span>UI</span><b>{cfg.uiId || EMPTY}</b></div>
              <div className="nvFact"><span>{viaGw ? "Token perangkat" : "Jalur"}</span><b>{viaGw ? (paired ? "Tersimpan" : "Belum ada") : cfg.transport.toUpperCase()}</b></div>
            </div>

            {needsPair && (
              <div className="nvList" style={{ gap: 10 }}>
                <PairLock filled={code.length} busy={pairing} error={!!pairErr} />
                <CodeInput value={code} onChange={(v) => { setCode(v); setPairErr(null); }} onComplete={(v) => void doPair(v)} error={!!pairErr} disabled={pairing} />
                {pairErr && <Note tone="bad" icon="alert">{pairErr}</Note>}
                <div className="nvActions">
                  <Btn kind="primary" icon="key" busy={pairing} disabled={code.length !== 6} onClick={() => void doPair()}>Pasangkan</Btn>
                  <Btn icon="qr" onClick={() => setScan((s) => !s)}>{scan ? "Batal pindai" : "Pindai QR"}</Btn>
                </div>
                {scan && <QrScan onResult={onQr} onClose={() => setScan(false)} />}
                <Note icon="wrench">Admin: dashboard → Pengaturan Sistem → Pasangkan tablet, atau <code className="nowrap">npm run pair -- {cfg.uiId || "<ui_id>"}</code> di server gateway. Kode berlaku 10 menit, sekali pakai.</Note>
              </div>
            )}

            <div className="nvActions">
              {cfg.transport !== "sim" && (info.status === "off" || info.status === "failed" || info.status === "replaced" || info.status === "error") && !needsPair && (
                <Btn kind="primary" icon="refresh" onClick={() => hmi.connect()}>{info.status === "off" ? "Sambungkan" : "Sambung lagi"}</Btn>
              )}
              {(info.status === "retrying" || info.status === "duplicate") && <Btn icon="refresh" onClick={() => hmi.connect()}>Coba lagi sekarang</Btn>}
              {(info.status === "duplicate" || info.status === "replaced") && viaGw && paired && (
                <ConfirmBtn icon="swap" confirm="Ketuk lagi untuk mengambil alih" onConfirm={() => hmi.takeover()}>Ambil alih sesi</ConfirmBtn>
              )}
              {info.status !== "off" && cfg.transport !== "sim" && <Btn kind="quiet" icon="power" onClick={() => hmi.disconnect()}>Putuskan</Btn>}
            </div>
            {info.status === "duplicate" && <Note tone="warn" icon="swap">Ambil alih menutup sesi perangkat lain itu. Pastikan perangkat tersebut memang sudah tidak dipakai di depan pasien.</Note>}
          </section>

          <Panel title="Simpan pengaturan" desc={dirty ? "Ada perubahan yang belum disimpan." : "Pengaturan tersimpan di tablet ini."}>
            {problems.length > 0 && <Note tone="warn" icon="alert">{problems.join(" ")}</Note>}
            <div className="nvList" style={{ marginTop: problems.length ? 12 : 0 }}>
              <Btn kind={dirty ? "primary" : undefined} icon={dirty ? "check" : "refresh"} block disabled={!!problems.length || (!dirty && draft.transport === "sim")} onClick={() => save(true)}>
                {draft.transport === "sim" ? "Simpan (mode simulasi)" : dirty ? "Simpan & sambungkan" : "Sambungkan ulang"}
              </Btn>
              <div className="nvActions">
                <Btn disabled={!dirty || !!problems.length} onClick={() => save(false)}>Simpan saja</Btn>
                <Btn kind="quiet" disabled={!dirty} onClick={() => setDraft(cfg)}>Batalkan perubahan</Btn>
              </div>
            </div>
          </Panel>

          {viaGw && paired && (
            <Panel title="Perangkat terpasang" desc="Token perangkat tersimpan aman di tablet; gateway hanya menyimpan sidik jarinya.">
              <dl className="nvKV">
                <dt>Instance</dt><dd className="mono">{hmi.instanceId ?? "…"}</dd>
                <dt>Status</dt><dd>{info.status === "session" ? "Sesi aktif" : text.title}</dd>
              </dl>
              <div className="nvActions" style={{ marginTop: 14 }}>
                <ConfirmBtn icon="trash" confirm="Ketuk lagi: lupakan perangkat" onConfirm={() => void hmi.unpair().then(() => notify.info("Perangkat dilupakan", "Pasangkan ulang dengan kode 6 digit untuk menyambung lagi."))}>Lupakan perangkat</ConfirmBtn>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
