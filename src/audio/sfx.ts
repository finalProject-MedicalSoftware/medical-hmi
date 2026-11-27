import type { RobotState } from "../states/machine";

/**
 * Efek suara (SFX) per state robot dan per perintah. Disintesis WebAudio di tablet: tanpa berkas, tanpa jaringan,
 * dan tidak tercampur dengan klip suara ElevenLabs. Tiap cue punya karakter sendiri supaya bisa dikenali tanpa melihat layar.
 */
type Tone = { f: number; t: number; d: number; to?: number; type?: OscillatorType; g?: number };
type Noise = { noise: true; t: number; d: number; hz: number; to?: number; g?: number };
export type Note = Tone | Noise;

export const CUES = {
  // ── state robot ──
  boot: [{ f: 330, t: 0, d: 0.5, to: 660, type: "triangle", g: 0.5 }, { f: 990, t: 0.42, d: 0.35, g: 0.4 }],
  task: [{ f: 587, t: 0, d: 0.16 }, { f: 784, t: 0.11, d: 0.22 }],
  moving: [{ noise: true, t: 0, d: 0.55, hz: 300, to: 900, g: 0.35 }, { f: 196, t: 0, d: 0.5, to: 247, type: "triangle", g: 0.35 }],
  arrived: [{ f: 523, t: 0, d: 0.35 }, { f: 659, t: 0.14, d: 0.35 }, { f: 784, t: 0.28, d: 0.6 }],
  rotating: [{ noise: true, t: 0, d: 0.7, hz: 500, to: 1800, g: 0.3 }, { f: 262, t: 0.05, d: 0.6, to: 392, type: "triangle", g: 0.3 }],
  waiting: [{ f: 880, t: 0, d: 0.9, g: 0.45 }, { f: 1320, t: 0, d: 0.7, g: 0.12 }],
  collected: [{ f: 659, t: 0, d: 0.18 }, { f: 880, t: 0.1, d: 0.18 }, { f: 1175, t: 0.2, d: 0.55 }],
  notCollected: [{ f: 523, t: 0, d: 0.3 }, { f: 392, t: 0.22, d: 0.5 }],
  stuck: [{ f: 330, t: 0, d: 0.18, to: 294, type: "square", g: 0.18 }, { f: 330, t: 0.26, d: 0.18, to: 294, type: "square", g: 0.18 }],
  lowBattery: [{ f: 659, t: 0, d: 0.2 }, { f: 523, t: 0.2, d: 0.2 }, { f: 392, t: 0.4, d: 0.45 }],
  sleeping: [{ f: 523, t: 0, d: 0.9, to: 262, g: 0.4 }],
  error: [{ f: 220, t: 0, d: 0.3, type: "sawtooth", g: 0.16 }, { f: 185, t: 0.32, d: 0.45, type: "sawtooth", g: 0.16 }],
  estop: [0, 0.32, 0.64].flatMap((t) => [{ f: 988, t, d: 0.22, type: "square" as const, g: 0.22 }, { f: 740, t: t + 0.11, d: 0.11, type: "square" as const, g: 0.22 }]),
  call: [{ f: 440, t: 0, d: 0.25 }, { f: 554, t: 0, d: 0.25, g: 0.6 }, { f: 440, t: 0.4, d: 0.25 }, { f: 554, t: 0.4, d: 0.25, g: 0.6 }],
  // ── perintah / aksi ──
  send: [{ f: 1047, t: 0, d: 0.09, g: 0.5 }, { f: 1568, t: 0.06, d: 0.12, g: 0.4 }],
  presentDone: [{ f: 784, t: 0, d: 0.16 }, { f: 1047, t: 0.12, d: 0.3 }],
  pickupConfirm: [{ f: 698, t: 0, d: 0.14 }, { f: 880, t: 0.1, d: 0.14 }, { f: 1047, t: 0.2, d: 0.35 }],
  scanOk: [{ f: 1319, t: 0, d: 0.12 }, { f: 1760, t: 0.09, d: 0.22 }],
  scanFail: [{ f: 311, t: 0, d: 0.16, type: "square", g: 0.2 }, { f: 262, t: 0.18, d: 0.26, type: "square", g: 0.2 }],
  tap: [{ f: 1200, t: 0, d: 0.05, g: 0.35 }],
} satisfies Record<string, Note[]>;
export type Cue = keyof typeof CUES;

/** State → cue. null = tanpa SFX. ARRIVED & WAITING_PICKUP sudah punya nada sebelum kalimat (Stage), jadi tidak diulang. */
export const STATE_CUE: Record<RobotState, Cue | null> = {
  BOOTING: "boot", IDLE: null, TASK_RECEIVED: "task", MOVING: "moving", ARRIVED: null, PRESENTING: null,
  IN_CALL: "call", ROTATING: "rotating", WAITING_PICKUP: null, COLLECTED: "collected", NOT_COLLECTED: "notCollected",
  STUCK: "stuck", LOW_BATTERY: "lowBattery", SLEEPING: "sleeping", ERROR: "error", EMERGENCY_STOP: "estop",
};

/** Kode frame keluar (HMI → robot) → cue. Kode lain memakai "send"; laporan latar belakang tanpa suara. */
const COMMAND_CUE: Record<string, Cue | null> = {
  PRESENT_DONE: "presentDone", PICKUP_CONFIRM: "pickupConfirm", HMI_REPORT: null, CALL_STATE: null,
};
export const commandCue = (code: string): Cue | null => (code in COMMAND_CUE ? COMMAND_CUE[code] : "send");

export const CUE_LABEL: Record<Cue, string> = {
  boot: "Menyala", task: "Tugas masuk", moving: "Berjalan", arrived: "Tiba", rotating: "Berputar", waiting: "Menunggu diambil",
  collected: "Obat diambil", notCollected: "Tidak diambil", stuck: "Tersangkut", lowBattery: "Baterai rendah", sleeping: "Tidur",
  error: "Galat", estop: "Henti darurat", call: "Panggilan", send: "Perintah terkirim", presentDone: "Penjelasan selesai",
  pickupConfirm: "Serah manual", scanOk: "Gelang cocok", scanFail: "Gelang tidak cocok", tap: "Ketukan",
};

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

/** Mainkan cue. volume 0..1 (sudah dikali volume utama). Diam bila WebAudio tidak ada. */
export function playSfx(cue: Cue, volume: number) {
  if (volume <= 0 || typeof AudioContext === "undefined") return;
  try {
    const a = (ctx ??= new AudioContext());
    void a.resume();
    const out = a.createGain();
    out.gain.value = 0.22 * volume;
    out.connect(a.destination);
    const now = a.currentTime + 0.01;
    for (const n of CUES[cue] as Note[]) {
      const g = a.createGain();
      const peak = n.g ?? 1, t0 = now + n.t, t1 = t0 + n.d;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.02, n.d / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t1);
      if ("noise" in n) {
        noiseBuf ??= (() => { const b = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
        const src = a.createBufferSource(), bp = a.createBiquadFilter();
        src.buffer = noiseBuf; bp.type = "bandpass"; bp.Q.value = 2.5;
        bp.frequency.setValueAtTime(n.hz, t0); if (n.to) bp.frequency.exponentialRampToValueAtTime(n.to, t1);
        src.connect(bp).connect(g).connect(out); src.start(t0); src.stop(t1 + 0.05);
      } else {
        const o = a.createOscillator();
        o.type = n.type ?? "sine";
        o.frequency.setValueAtTime(n.f, t0); if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t1);
        o.connect(g).connect(out); o.start(t0); o.stop(t1 + 0.05);
      }
    }
  } catch { /* abaikan */ }
}
