import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { EMPTY } from "../ui/empty";
import { Face, FACE_MODES } from "../face/Face";
import { EXPRESSION_NAMES } from "../face/expressions";
import { STATE_LABELS, type RobotState } from "../states/machine";
import { STATE_FRAMES } from "../sim/stateFrames";
import { CATALOG, defaultPick, type Pick } from "../sim/catalog";
import { isNative, kiosk, type KioskState } from "../native";
import { useNight } from "../theme";
import { CUE_LABEL, CUES, type Cue } from "../audio/sfx";
import { TRANSPORT_LABEL, endpoint } from "../link/config";
import { Btn, ConfirmBtn, Field, Note, Panel, Range, Row, Seg, Switch } from "./controls";
import { ROBOT_NAME } from "../link/presence";
import { LINK_LABEL, toneOf } from "./LinkFigure";
import type { SettingsCtx } from "./context";

type P = { ctx: SettingsCtx };

export function UsbPage({ ctx }: P) {
  const { cfg, info } = ctx.hmi;
  const port = cfg.usbPort || 12345;
  const active = cfg.transport === "usb";
  return (
    <div className="nvPage">
      <div className="nvCols">
        <Panel title="Kabel USB (ADB forward)" desc="Cadangan bila Wi-Fi tidak tersedia. Tablet membuka WebSocket ke 127.0.0.1 lewat plugin native.">
          <div className="nvRows">
            <Row title="Status jalur USB" desc={active ? "Jalur aktif saat ini." : "Belum dipakai. Pilih jalur USB di submenu Koneksi."}>
              <span className="nvPill" data-tone={active ? (toneOf(info.status) === "ok" ? "ok" : toneOf(info.status) === "bad" ? "bad" : "warn") : undefined}>{active ? (info.status === "session" ? "Tersambung" : info.status) : "Tidak aktif"}</span>
            </Row>
            <Row title="Alamat di tablet" desc="Port diatur di Koneksi → Alamat & identitas."><code>ws://127.0.0.1:{port}</code></Row>
            <Row title="Plugin WebSocket native" desc={isNative() ? "Berjalan di APK: soket dibuka oleh Android, bukan WebView." : "Di browser, USB memakai WebSocket biasa (untuk uji di laptop)."}>
              <span className="nvPill" data-tone={isNative() ? "ok" : undefined}>{isNative() ? "APK" : "Browser"}</span>
            </Row>
          </div>
        </Panel>
        <Panel title="Menyiapkan di robot" desc="Langkah ini disesuaikan saat konfigurasi robot (belum diuji di robot).">
          <ol className="nvSteps">
            <li>Aktifkan <b>USB debugging</b> di tablet, sambungkan kabel ke komputer robot.</li>
            <li>Di komputer robot jalankan <code>adb reverse tcp:{port} tcp:8765</code>, sehingga port {port} tablet menuju nevo_ws_bridge robot.</li>
            <li>Di tablet pilih jalur <b>Kabel USB</b>, isi port {port}, lalu Simpan &amp; sambungkan.</li>
            <li>Bila putus saat kabel dicabut, tablet mencoba lagi otomatis (3 → 30 dtk).</li>
          </ol>
        </Panel>
      </div>
    </div>
  );
}

export function SoundDisplayPage({ ctx }: P) {
  const { prefs, setPrefs, voice } = ctx;
  const night = useNight(prefs.timeOfDay);
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel title="Layar" desc={isNative() ? "Mengatur kecerahan tablet langsung." : "Di browser hanya meredupkan tampilan; di APK mengatur kecerahan tablet."}>
            <div className="nvRows">
              <Row title="Kecerahan"><Range label="Kecerahan" min={10} max={100} unit="%" value={prefs.brightness} onChange={(v) => setPrefs({ brightness: v })} /></Row>
              <Row title="Suasana pagi/malam" desc="Kamar 3D, wajah Lentera, layar Bersiap dan Memetakan. Otomatis: malam pukul 18.00–05.59 mengikuti jam tablet.">
                <Seg label="Pagi atau malam" value={prefs.timeOfDay} options={[["auto", "Otomatis"], ["day", "Pagi"], ["night", "Malam"]]} onChange={(v) => setPrefs({ timeOfDay: v })} />
              </Row>
              <Row title="Kedipan mata" desc="Waktunya acak di sekitar nilai ini.">
                <Range label="Kedip tiap" min={1} max={8} step={0.5} unit=" dtk" value={prefs.blinkEverySec} onChange={(v) => setPrefs({ blinkEverySec: v })} />
              </Row>
            </div>
          </Panel>
          <Panel title="Wajah robot">
            <div className="nvChoices" role="radiogroup" aria-label="Mode wajah" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              {FACE_MODES.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={ctx.face.mode === m.id} className="nvChoice nvFaceChoice" onClick={() => ctx.face.setMode(m.id)}>
                  <span className="nvFaceArt"><Face mode={m.id} expression="friendly" reducedMotion night={night} /></span>
                  <b>{m.label}</b>
                  <span className="nvTick" aria-hidden="true"><Icon name="check" size={14} strokeWidth={3} /></span>
                </button>
              ))}
            </div>
          </Panel>
        </div>
        <div className="nvCol">
          <Panel title="Suara" desc="Satu suara rekaman ElevenLabs; kalimat yang belum direkam hanya tampil di layar.">
            <div className="nvRows">
              <Row title="Robot berbicara" desc="Membacakan aturan pakai persis seperti teks di layar."><Switch label="Robot berbicara" checked={prefs.voiceOn} onChange={(v) => setPrefs({ voiceOn: v })} /></Row>
              <Row title="Volume utama"><Range label="Volume utama" min={0} max={100} unit="%" value={prefs.volume} onChange={(v) => setPrefs({ volume: v })} /></Row>
              <Row title="Volume suara perawat"><Range label="Volume suara perawat" min={0} max={100} unit="%" value={prefs.voiceVolume} onChange={(v) => setPrefs({ voiceVolume: v })} /></Row>
              <Row title="Kecepatan bicara"><Range label="Kecepatan bicara" min={0.6} max={1.3} step={0.05} unit="×" value={prefs.voiceRate} onChange={(v) => setPrefs({ voiceRate: v })} /></Row>
              <Row title="Klip suara" desc={voice.missing.length ? `Belum direkam: ${voice.missing.join(" · ")}` : "Semua kalimat terakhir punya rekaman."}>
                <div className="nvActions">
                  <span className="nvPill" data-tone={!voice.clips ? "bad" : voice.missing.length ? "warn" : "ok"}>{voice.clips ? `${voice.clips} klip` : "Belum ada klip"}</span>
                  <Btn icon="play" onClick={() => voice.speak("Obat 1 dari 2. Paracetamol 500mg Tablet. Minum 1 tablet. 3 kali sehari. Sesudah makan.")}>Tes suara</Btn>
                </div>
              </Row>
            </div>
          </Panel>
          <Panel title="Efek suara" desc="Bunyi pendek untuk tiap state robot dan tiap perintah, terpisah dari suara bicara.">
            <div className="nvRows">
              <Row title="Efek suara aktif"><Switch label="Efek suara aktif" checked={prefs.sfxOn} onChange={(v) => setPrefs({ sfxOn: v })} /></Row>
              <Row title="Volume efek"><Range label="Volume efek" min={0} max={100} unit="%" value={prefs.sfxVolume} onChange={(v) => setPrefs({ sfxVolume: v })} /></Row>
              <Row stack title="Dengarkan" desc="Ketuk untuk mencoba tiap bunyi.">
                <div className="nvSfxGrid">
                  {(Object.keys(CUES) as Cue[]).map((c) => <Btn key={c} kind="quiet" icon="play" disabled={!prefs.sfxOn} onClick={() => ctx.sfx(c)}>{CUE_LABEL[c]}</Btn>)}
                </div>
              </Row>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function CamPreview({ stream, nose, flip }: { stream: MediaStream; nose?: { x: number; y: number }; flip: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current) { ref.current.srcObject = stream; void ref.current.play().catch(() => undefined); } }, [stream]);
  return (
    <div className="camPrev nvCam"><video ref={ref} muted playsInline />
      {nose && <span className="camDot" style={{ left: `${nose.x * 100}%`, top: `${nose.y * 100}%` }} />}
      <span className="camHint">{nose ? "Wajah terdeteksi" : "Mencari wajah…"}{flip ? " · arah dibalik" : ""}</span></div>
  );
}

export function CameraPage({ ctx }: P) {
  const { vision, prefs, setPrefs } = ctx;
  const h = vision.hand;
  const need = h?.need ?? 2;
  const step = (ok: boolean | undefined, label: string) => <span className="nvPill" data-tone={ok ? "ok" : undefined}><Icon name={ok ? "check" : "circle"} /> {label}</span>;
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel title="Kamera pintar" desc="Mata mengikuti wajah, bangun saat ada orang, balas lambaian. Diproses di tablet; tidak merekam atau mengirim gambar.">
            <div className="nvRows">
              <Row title="Aktifkan kamera" desc="Mati otomatis saat panggilan video."><Switch label="Aktifkan kamera pintar" checked={vision.on} onChange={vision.setOn} /></Row>
              <Row title="Status">
                <span className="nvPill" data-tone={vision.status === "on" ? "ok" : vision.status === "error" ? "bad" : vision.status === "loading" ? "warn" : undefined}>
                  {vision.status === "off" ? "Mati" : vision.status === "loading" ? "Memuat model…" : vision.status === "on" ? (vision.present ? "Ada orang" : "Tidak ada orang") : `Galat: ${vision.error}`}
                </span>
              </Row>
              <Row title="Balik arah kiri-kanan" desc="Nyalakan bila mata robot menoleh ke arah yang salah."><Switch label="Balik arah kiri-kanan" checked={prefs.flipCamera} onChange={(v) => setPrefs({ flipCamera: v })} /></Row>
              <Row title="Kepekaan lambaian">
                <Seg label="Kepekaan lambaian" value={prefs.waveSensitivity} options={[["low", "Rendah"], ["mid", "Sedang"], ["high", "Tinggi"]]} onChange={(v) => setPrefs({ waveSensitivity: v })} />
              </Row>
            </div>
          </Panel>
        </div>
        <div className="nvCol">
          <Panel title="Latihan lambaian" desc={`Angkat telapak terbuka setinggi wajah, lalu goyangkan kiri-kanan ${need}×.`} aside={<span className="nvPill num nowrap">Lambaian: {vision.waves}</span>}>
            {vision.on && vision.stream ? <CamPreview stream={vision.stream} nose={vision.nose} flip={prefs.flipCamera} /> : <div className="nvEmpty">Nyalakan kamera untuk melihat pratinjau dan latihan.</div>}
            <div className="nvActions" style={{ marginTop: 12 }}>{step(h?.seen, "Tangan terlihat")}{step(h?.raised, "Terangkat")}{step(h?.open, "Telapak terbuka")}</div>
            <div className="nvActions" style={{ marginTop: 10, alignItems: "center" }}>
              <span className="nvSwingLabel">Ayunan</span>
              {Array.from({ length: need }, (_, i) => <span key={i} className="nvSwing" data-on={i < (h?.swings ?? 0) ? "" : undefined} />)}
              {import.meta.env.DEV && <Btn kind="quiet" icon="hand" onClick={vision.simulateWave}>Simulasikan lambaian</Btn>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function CallPage({ ctx }: P) {
  const { call } = ctx;
  const idle = call.phase === "idle";
  let iceOk = true;
  try { JSON.parse(call.settings.iceServers); } catch { iceOk = false; }
  return (
    <div className="nvPage">
      <div className="nvCols">
        <Panel title="Panggilan suara perawat" desc="Perawat menelepon tablet dari web monitoring; tablet mengangkat otomatis dan pasien cukup bicara. Panggilan diakhiri dari web. Mikrofon butuh koneksi aman (HTTPS).">
          <div className="nvRows">
            <Row title="Status panggilan"><span className="nvPill" data-tone={idle ? undefined : "warn"}>{idle ? "Tidak ada panggilan" : call.phase}</span></Row>
          </div>
          <div className="nvActions" style={{ marginTop: 12 }}>
            {import.meta.env.DEV && <Btn kind="primary" icon="phone" disabled={!idle} onClick={call.simulateIncoming}>Uji: perawat tiruan menelepon</Btn>}
            <Btn icon="phone" disabled={!idle} onClick={call.start}>Uji: telepon web perawat</Btn>
          </div>
        </Panel>
        <Panel title="Server ICE" desc="Kosong ([]) = hanya jaringan lokal (rumah sakit).">
          <Field label="ICE servers (JSON)" error={iceOk ? null : "Bukan JSON yang valid."} hint='Contoh: [{"urls":"stun:stun.example.org:3478"}]'>
            <input className="nvInput mono" spellCheck={false} value={call.settings.iceServers} aria-invalid={!iceOk} onChange={(e) => call.setSettings({ ...call.settings, iceServers: e.target.value })} />
          </Field>
        </Panel>
      </div>
    </div>
  );
}

export function SecurityPage({ ctx }: P) {
  const { prefs, setPrefs } = ctx;
  const [pin, setPin] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(false), 2500); return () => clearTimeout(t); }, [saved]);
  const [lock, setLock] = useState<KioskState | null>(null);
  useEffect(() => { void kiosk("status").then(setLock); }, []);
  return (
    <div className="nvPage">
      <div className="nvCols">
        <Panel title="PIN Mode Perawat" desc="Mode Perawat dibuka dengan tekan-tahan pojok kanan atas 2 detik.">
          <div className="nvRows">
            <Row title="Minta PIN" desc={prefs.pinEnabled ? "Aktif. Pasien tidak bisa membuka pengaturan." : "Mati: siapa pun yang menahan pojok layar bisa masuk. Nyalakan sebelum dipakai di ruangan."}>
              <Switch label="Minta PIN" checked={prefs.pinEnabled} onChange={(v) => setPrefs({ pinEnabled: v })} />
            </Row>
            <Row title="Ganti PIN" desc={prefs.pin === "1234" ? "Masih PIN bawaan (1234). Ganti sebelum dipakai." : "PIN sudah diganti."} stack>
              <div className="nvActions">
                <input className="nvInput num nvPin" style={{ maxWidth: 200 }} inputMode="numeric" maxLength={4} value={pin} aria-label="PIN baru 4 digit"
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="4 digit" />
                <Btn kind="primary" icon="check" disabled={pin.length !== 4} onClick={() => { setPrefs({ pin }); setPin(""); setSaved(true); }}>Simpan PIN</Btn>
                {saved && <span className="nvPill" data-tone="ok" role="status"><Icon name="check" /> Tersimpan</span>}
              </div>
            </Row>
          </div>
        </Panel>
        <Panel title="Di samping pasien" desc="Keduanya membuat robot berangkat tanpa ditekan perawat. Uji dulu dengan robot sebelum dinyalakan.">
          <div className="nvRows">
            <Row title="Konfirmasi ambil dengan gelang" desc="Sesudah mengambil obat, pasien menunjukkan gelang sekali lagi lalu robot berangkat. Setelah robot berputar, kamera tablet membelakangi pasien: siapkan scanner genggam.">
              <Switch label="Konfirmasi ambil dengan gelang" checked={prefs.rescanPickup} onChange={(v) => setPrefs({ rescanPickup: v })} />
            </Row>
            <Row title="Bawa obat kembali bila tidak ada tanggapan" desc="Gelang tidak cocok atau obat tidak diambil, perawat sudah dipanggil lewat web, dan 5 menit tidak ada yang datang.">
              <Switch label="Bawa obat kembali bila tidak ada tanggapan" checked={prefs.autoReturn} onChange={(v) => setPrefs({ autoReturn: v })} />
            </Row>
          </div>
        </Panel>
        {lock && (
          <Panel title="Kunci aplikasi (kiosk)" desc={lock.available ? "Tombol Home dan aplikasi lain tidak bisa dibuka selama terkunci." : "Belum disiapkan. Tablet perlu dijadikan milik aplikasi lewat ADB, lihat README."}>
            {lock.available && (
              <div className="nvActions">
                {lock.locked
                  ? <ConfirmBtn icon="lock" confirm="Ketuk lagi untuk membuka kunci" onConfirm={() => void kiosk("unlock").then(setLock)}>Buka kunci sementara</ConfirmBtn>
                  : <Btn kind="primary" icon="lock" onClick={() => void kiosk("lock").then(setLock)}>Kunci lagi</Btn>}
              </div>
            )}
          </Panel>
        )}
        <Panel title="Data di tablet ini">
          <ul className="nvSteps">
            <li>Token perangkat disimpan di penyimpanan aplikasi Android, tidak di halaman web; di log hanya 4 karakter awal.</li>
            <li>Data obat dan pasien dibuang dari layar saat robot berjalan atau diam.</li>
            <li>Laporan interaksi (tanpa nama dan nomor rekam medis) disimpan paling lama 7 hari sampai terkirim ke server.</li>
            <li>Kamera diproses di tablet, tidak direkam dan tidak dikirim.</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

const TIME = (t: number) => new Date(t).toLocaleTimeString("id-ID", { hour12: false });

export function DiagnosticsPage({ ctx }: P) {
  const { hmi } = ctx;
  const s = hmi.hmi;
  return (
    <div className="nvPage">
      <div className="nvCols">
        <div className="nvCol">
          <Panel title="Frame terakhir" desc="40 frame terakhir: masuk, keluar, dan perubahan sambungan. Token disamarkan."
            aside={<span className="nvPill num">{hmi.log.length}</span>}>
            {hmi.log.length ? (
              <div className="nvLog" role="log" aria-label="Log frame">
                {hmi.log.map((l, i) => (
                  <div key={i}><span className="t">{TIME(l.at)}</span><span className="d" data-dir={l.dir}>{l.dir === "in" ? "masuk" : l.dir === "out" ? "keluar" : "info"}</span><span className="c">{l.code}</span><span className="x">{l.text}</span></div>
                ))}
              </div>
            ) : <div className="nvEmpty">Belum ada frame. Sambungkan ke robot atau jalankan demo di Pengembang.</div>}
          </Panel>
        </div>
        <div className="nvCol">
          <Panel title="Robot" desc="Keadaan yang dibaca dari frame robot.">
            <dl className="nvKV">
              <dt>Robot</dt><dd>{ROBOT_NAME} ({hmi.cfg.robotId || EMPTY}) · {hmi.robotOnline ? "tersambung" : "belum tersambung"}</dd>
              <dt>Keadaan</dt><dd>{STATE_LABELS[s.state]}</dd>
              <dt>Tujuan</dt><dd className="num">{s.sequence ?? EMPTY}</dd>
              <dt>Baterai</dt><dd className="num">{s.battery !== null ? `${s.battery}%` : EMPTY}</dd>
              <dt>Kesiapan</dt><dd>{s.init ? `${s.init.status}${s.init.mode ? ` · ${s.init.mode}` : ""}` : EMPTY}</dd>
              <dt>Galat</dt><dd>{s.error ?? "tidak ada"}</dd>
            </dl>
          </Panel>
          <Panel title="Aplikasi & sambungan">
            <dl className="nvKV">
              <dt>Versi</dt><dd className="num">HMI NEVO {ctx.version}</dd>
              <dt>Platform</dt><dd>{isNative() ? "APK Android" : "Browser"}</dd>
              <dt>Jalur</dt><dd>{TRANSPORT_LABEL[hmi.cfg.transport]}</dd>
              <dt>Alamat</dt><dd className="mono">{endpoint(hmi.cfg) || EMPTY}</dd>
              <dt>Sambungan</dt><dd>{LINK_LABEL[hmi.info.status]}{hmi.info.detail ? ` · ${hmi.info.detail}` : ""}</dd>
              <dt>Instance</dt><dd className="mono">{hmi.instanceId ?? "…"}</dd>
              <dt>Token</dt><dd>{hmi.paired ? "tersimpan (disamarkan)" : "belum ada"}</dd>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}

const MEALS = [["ANYTIME", "Kapan saja"], ["BEFORE_MEAL", "Sebelum makan"], ["AFTER_MEAL", "Sesudah makan"], ["WITH_MEAL", "Bersama makan"]] as const;

export function DeveloperPage({ ctx }: P) {
  const { dev, face } = ctx;
  const upd = (code: string, patch: Partial<Pick>) => dev.setPicks((l) => l.map((p) => (p.code === code ? { ...p, ...patch } : p)));
  const toggle = (code: string) => dev.setPicks((l) => (l.some((p) => p.code === code) ? l.filter((p) => p.code !== code) : [...l, defaultPick(CATALOG.find((c) => c.code === code)!)]));
  return (
    <div className="nvPage">
      <Note tone="warn" icon="wrench">Alat pengembang menyuntik frame tiruan ke layar. Jangan dipakai saat robot sedang melayani pasien.</Note>
      <div className="nvCols">
        <div className="nvCol">
          <Panel title="Demo" desc="Pengantaran: robot menyala → menerima tugas → tiba → scan gelang otomatis → aturan pakai → berputar → ambil di tray 3D → pulang. Pemetaan: Bersiap → Memetakan (3 titik) → kembali ke navigasi. Ganti Pagi/Malam di Layar & suara.">
            <div className="nvActions">
              <Btn kind="primary" icon="play" busy={dev.running} onClick={dev.run}>{dev.running ? "Demo berjalan" : "Jalankan demo"}</Btn>
              <Btn icon="map" disabled={dev.running} onClick={dev.runMapping}>Demo pemetaan</Btn>
              {dev.running && <Btn icon="close" onClick={dev.stop}>Hentikan</Btn>}
            </div>
            <div className="nvRows" style={{ marginTop: 8 }}>
              <Row title="Obat otomatis diambil" desc="Seolah kamera tray melihat obat diambil."><Switch label="Obat otomatis diambil" checked={dev.autoPickup} onChange={dev.setAutoPickup} /></Row>
              <Row title="Scanner gelang (HID)" desc="Seperti scanner genggam: ketik MRN cepat lalu Enter.">
                <div className="nvActions"><Btn onClick={() => dev.scan(dev.sampleMrn)}>Gelang cocok</Btn><Btn onClick={() => dev.scan("SYN-MRN-999")}>Pasien lain</Btn></div>
              </Row>
            </div>
          </Panel>
          <Panel title="Obat untuk animasi" desc="Mengikuti seed SIMRS Dummy." aside={<Btn kind="primary" icon="play" disabled={!dev.picks.length} onClick={dev.sendBrief}>Kirim BRIEF ({dev.picks.length})</Btn>}>
            <div className="medList">
              {CATALOG.map((c) => {
                const pick = dev.picks.find((p) => p.code === c.code);
                return (
                  <div key={c.code} className={`medRow ${pick ? "on" : ""}`}>
                    <label className="medHead"><input type="checkbox" checked={!!pick} onChange={() => toggle(c.code)} /><span><b>{c.name}</b><small>{c.category}{c.handling !== "NONE" ? ` · ${c.handling}` : ""} · {c.route}</small></span></label>
                    {pick && c.route !== "INJECTION" && (
                      <div className="medCtl">
                        <label>Jumlah<select value={pick.amount} onChange={(e) => upd(c.code, { amount: Number(e.target.value) })}>{[0.5, 1, 1.5, 2, 3, 4].map((n) => <option key={n} value={n}>{n} {c.doseUnit}</option>)}</select></label>
                        <label>Kali/hari<select value={pick.timesPerDay} onChange={(e) => upd(c.code, { timesPerDay: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}×</option>)}</select></label>
                        <label>Makan<select value={pick.mealTiming} onChange={(e) => upd(c.code, { mealTiming: e.target.value as Pick["mealTiming"] })}>{MEALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                        <label>Hari<select value={pick.durationDays ?? 0} onChange={(e) => upd(c.code, { durationDays: Number(e.target.value) || null })}>{[0, 3, 5, 7, 10, 14, 21].map((n) => <option key={n} value={n}>{n || "-"}</option>)}</select></label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
        <div className="nvCol">
          <Panel title="Paksa keadaan" desc="Kirim frame robot tiruan untuk melihat tiap layar.">
            <div className="nvActions">
              {(Object.keys(STATE_FRAMES) as RobotState[]).map((st) => <Btn key={st} kind="quiet" onClick={() => dev.forceState(st)}>{STATE_LABELS[st]}</Btn>)}
              <ConfirmBtn kind="danger" icon="stop" confirm="Ketuk lagi: kirim henti darurat" onConfirm={() => dev.push({ code: "EMERGENCY_STOP", data: { reason: "uji dari Pengaturan" } }, "EMERGENCY_STOP (uji)")}>Henti darurat (uji)</ConfirmBtn>
            </div>
          </Panel>
          <Panel title="Uji ekspresi" desc="Tahan satu ekspresi di wajah; ketuk lagi untuk melepas.">
            <div className="nvActions">
              {EXPRESSION_NAMES.map((n) => <Btn key={n} kind={face.override === n ? "primary" : "quiet"} onClick={() => face.setOverride(face.override === n ? null : n)}>{n}</Btn>)}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
