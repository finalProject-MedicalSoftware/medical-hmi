import { useCallback, useEffect, useRef, useState } from "react";
import { estimateSpeechMs, speakable } from "./speech";
import { phraseKey, splitSentences } from "./phrases";

export interface VoiceApi {
  speak: (text: string) => void; cancel: () => void; chime: () => void;
  speaking: boolean; supported: boolean; voiceName: string | null;
  /** Jumlah klip suara rekaman yang tersedia (0 = semua memakai TTS perangkat). */
  clips: number;
}

const BASE = import.meta.env.BASE_URL;
/** Kecepatan acuan: klip public/voice sudah direkam/diproses pelan untuk tempo ini (prefs.voiceRate bawaan). */
const CLIP_RATE = 0.75;
/** Jeda antar kalimat (ms): pendengar lansia butuh waktu mencerna; lebih lama setelah nama obat/nomor obat. */
const PAUSE_MS = 650, PAUSE_LONG_MS = 900;

/**
 * Suara robot. Tiap ucapan dipecah per kalimat lalu diputar berurutan:
 * - kalimat yang punya klip rekaman (`public/voice/manifest.json`, dibuat dengan ElevenLabs/Azure/Google) diputar sebagai audio;
 * - sisanya (mis. nama obat baru dari SIMRS) diucapkan TTS perangkat berbahasa Indonesia.
 * Browser memblokir suara sebelum ada interaksi pertama, jadi `unlock` dipanggil saat sentuhan pertama.
 */
export function useVoice({ enabled, volume, rate }: { enabled: boolean; volume: number; rate: number }): VoiceApi {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  const supported = !!synth && typeof SpeechSynthesisUtterance !== "undefined";
  const [speaking, setSpeaking] = useState(false);
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [clips, setClips] = useState(0);
  const voice = useRef<SpeechSynthesisVoice | null>(null);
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
    }).catch(() => { /* tanpa klip: TTS saja */ });
  }, []);

  useEffect(() => {
    if (!supported) return;
    const pick = () => {
      const vs = synth!.getVoices();
      const v = vs.find((x) => /^id[-_]ID$/i.test(x.lang)) ?? vs.find((x) => /^id/i.test(x.lang)) ?? null;
      voice.current = v; setVoiceName(v?.name ?? null);
    };
    pick();
    synth!.addEventListener?.("voiceschanged", pick);
    const unlock = () => { try { ctx.current ??= new AudioContext(); void ctx.current.resume(); } catch { /* abaikan */ } };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => { synth!.removeEventListener?.("voiceschanged", pick); window.removeEventListener("pointerdown", unlock); synth!.cancel(); };
  }, [supported, synth]);

  const stopAll = useCallback(() => {
    run.current += 1;
    if (supported) synth!.cancel();
    if (audio.current) { audio.current.pause(); audio.current = null; }
  }, [supported, synth]);

  const cancel = useCallback(() => { stopAll(); setSpeaking(false); }, [stopAll]);

  /** Batas tunggu satu kalimat: TTS/audio di Chrome/WebView kadang tidak pernah memberi `onend` → layar tertahan selamanya. */
  const guard = (text: string, done: () => void, stop: () => void) => {
    const t = setTimeout(() => { stop(); done(); }, estimateSpeechMs(text, opts.current.rate) * 1.8 + 2500);
    return () => { clearTimeout(t); done(); };
  };
  const sayTts = (text: string) => new Promise<void>((resolve) => {
    const o = opts.current;
    if (!supported) return resolve();
    const done = guard(text, resolve, () => synth!.cancel());
    const u = new SpeechSynthesisUtterance(speakable(text));
    u.lang = "id-ID"; if (voice.current) u.voice = voice.current;
    u.rate = o.rate; u.pitch = 1.0; u.volume = Math.min(1, o.volume);
    u.onend = () => done(); u.onerror = () => done();
    synth!.speak(u);
  });
  const playClip = (file: string, text: string) => new Promise<void>((resolve) => {
    const a = new Audio(`${BASE}voice/${file}`);
    const done = guard(text, resolve, () => a.pause());
    a.volume = Math.min(1, opts.current.volume);
    // klip sudah pelan (acuan CLIP_RATE); ikuti pengaturan kecepatan dengan batas wajar, nada suara tetap
    a.preservesPitch = true;
    a.playbackRate = Math.min(1.25, Math.max(0.85, opts.current.rate / CLIP_RATE));
    audio.current = a;
    a.onended = () => done(); a.onerror = () => done();
    a.play().catch(() => done());
  });

  const speak = useCallback((text: string) => {
    const o = opts.current;
    if (!o.enabled || o.volume <= 0 || !text.trim()) return;
    stopAll();
    const id = run.current;
    const parts = splitSentences(text);
    setSpeaking(true);
    void (async () => {
      for (const p of parts) {
        if (run.current !== id) return;
        const file = manifest.current[phraseKey(p)];
        if (file) await playClip(file, p); else await sayTts(p);
        if (run.current !== id) return;
        // jeda napas antar kalimat; lebih panjang setelah "Obat 1 dari 2." dan nama obat agar sempat dicerna
        const long = /^Obat \d+ dari \d+/i.test(p) || !file;
        await new Promise((r) => setTimeout(r, long ? PAUSE_LONG_MS : PAUSE_MS));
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

  return { speak, cancel, chime, speaking, supported: supported || clips > 0, voiceName, clips };
}
