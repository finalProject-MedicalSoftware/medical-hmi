import { useCallback, useEffect, useRef, useState } from "react";
import { estimateSpeechMs } from "./speech";
import { phraseKey, splitSentences } from "./phrases";

export interface VoiceApi {
  speak: (text: string) => void; cancel: () => void; chime: () => void;
  speaking: boolean; supported: boolean;
  /** Jumlah klip suara rekaman yang tersedia (0 = robot diam, teks tetap tampil). */
  clips: number;
  /** Kalimat terakhir yang dilewati karena belum punya klip (untuk cek di simulator). */
  missing: string[];
}

const BASE = import.meta.env.BASE_URL;
/** Kecepatan acuan: klip public/voice sudah direkam/diproses pelan untuk tempo ini (prefs.voiceRate bawaan). */
const CLIP_RATE = 0.75;
/** Jeda antar kalimat (ms): pendengar lansia butuh waktu mencerna; lebih lama setelah nama obat/nomor obat. */
const PAUSE_MS = 850, PAUSE_LONG_MS = 1150;

/**
 * Suara robot = HANYA klip rekaman satu suara ElevenLabs (`public/voice/manifest.json`).
 * Tiap ucapan dipecah per kalimat; kalimat tanpa klip dilewati (teksnya tetap di layar), tidak pernah memakai TTS
 * perangkat, agar suara tidak berganti-ganti di depan pasien.
 * Browser memblokir suara sebelum ada interaksi pertama, jadi `unlock` dipanggil saat sentuhan pertama.
 */
export function useVoice({ enabled, volume, rate }: { enabled: boolean; volume: number; rate: number }): VoiceApi {
  const [speaking, setSpeaking] = useState(false);
  const [clips, setClips] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const ctx = useRef<AudioContext | null>(null);
  const manifest = useRef<Record<string, string>>({});
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0); // id antrean aktif; antrean lama berhenti bila id berubah
  const opts = useRef({ enabled, volume, rate });
  opts.current = { enabled, volume, rate };

  useEffect(() => {
    fetch(`${BASE}voice/manifest.json`).then((r) => (r.ok ? r.json() : {})).then((m: Record<string, string>) => {
      manifest.current = m && typeof m === "object" ? m : {};
      setClips(Object.keys(manifest.current).length);
    }).catch(() => { /* tanpa klip: robot diam, teks tetap tampil */ });
    const unlock = () => { try { ctx.current ??= new AudioContext(); void ctx.current.resume(); } catch { /* abaikan */ } };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const stopAll = useCallback(() => {
    run.current += 1;
    if (audio.current) { audio.current.pause(); audio.current = null; }
  }, []);

  const cancel = useCallback(() => { stopAll(); setSpeaking(false); }, [stopAll]);

  /** Klip diputar dengan batas tunggu: audio di WebView kadang tidak pernah memberi `onended` → layar tertahan selamanya. */
  const playClip = (file: string, text: string) => new Promise<void>((resolve) => {
    const a = new Audio(`${BASE}voice/${file}`);
    const t = setTimeout(() => { a.pause(); resolve(); }, estimateSpeechMs(text, opts.current.rate) * 1.8 + 2500);
    const done = () => { clearTimeout(t); resolve(); };
    a.volume = Math.min(1, opts.current.volume);
    // klip sudah pelan (acuan CLIP_RATE); ikuti pengaturan kecepatan dengan batas wajar, nada suara tetap
    a.preservesPitch = true;
    a.playbackRate = Math.min(1.25, Math.max(0.85, opts.current.rate / CLIP_RATE));
    audio.current = a;
    a.onended = done; a.onerror = done;
    a.play().catch(done);
  });

  const speak = useCallback((text: string) => {
    const o = opts.current;
    if (!o.enabled || o.volume <= 0 || !text.trim()) return;
    stopAll();
    const id = run.current;
    const parts = splitSentences(text);
    const skip = parts.filter((p) => !manifest.current[phraseKey(p)]);
    if (skip.length) setMissing(skip);
    setSpeaking(true);
    void (async () => {
      for (const p of parts) {
        if (run.current !== id) return;
        const file = manifest.current[phraseKey(p)];
        if (!file) continue; // tanpa klip: tidak diucapkan (teks ada di layar)
        await playClip(file, p);
        if (run.current !== id) return;
        // jeda napas antar kalimat; lebih panjang setelah "Obat 1 dari 2." agar sempat dicerna
        await new Promise((r) => setTimeout(r, /^Obat \d+ dari \d+/i.test(p) ? PAUSE_LONG_MS : PAUSE_MS));
      }
      if (run.current === id) setSpeaking(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopAll]);

  /** Nada lembut dua not (pemberitahuan tanpa kata). */
  const chime = useCallback(() => {
    const o = opts.current;
    if (!o.enabled || o.volume <= 0) return;
    try {
      const a = (ctx.current ??= new AudioContext());
      void a.resume();
      [[660, 0], [880, 0.14]].forEach(([f, t]) => {
        const osc = a.createOscillator(), g = a.createGain();
        osc.type = "sine"; osc.frequency.value = f;
        g.gain.setValueAtTime(0, a.currentTime + t); g.gain.linearRampToValueAtTime(0.12 * o.volume, a.currentTime + t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + 0.4);
        osc.connect(g).connect(a.destination); osc.start(a.currentTime + t); osc.stop(a.currentTime + t + 0.45);
      });
    } catch { /* abaikan */ }
  }, []);

  return { speak, cancel, chime, speaking, supported: clips > 0, clips, missing };
}
