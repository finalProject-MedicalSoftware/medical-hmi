import { useEffect, useState } from "react";

/**
 * Deteksi "sedang bicara" dari level suara sebuah MediaStream (WebAudio AnalyserNode), tanpa pengenalan ucapan.
 * Dipakai panggilan suara perawat: suara perawat menggerakkan mulut wajah robot, mikrofon tablet mengisi meter.
 * Ambang + jeda tahan (hangover) mencegah mulut berkedip di sela suku kata.
 */
export const SPEAK_ON = 0.035; // RMS mulai dianggap bicara
export const SPEAK_OFF = 0.02; // RMS di bawah ini (setelah jeda tahan) dianggap diam
export const HANGOVER_MS = 260;

export interface VoiceGate { speaking: boolean; lastLoudAt: number }

/** Murni: perbarui status bicara dari satu sampel RMS. Histeresis on/off + jeda tahan. */
export function gateVoice(g: VoiceGate, rms: number, now: number): VoiceGate {
  if (rms >= SPEAK_ON || (g.speaking && rms >= SPEAK_OFF)) return { speaking: true, lastLoudAt: now };
  if (g.speaking && now - g.lastLoudAt < HANGOVER_MS) return g;
  return g.speaking ? { speaking: false, lastLoudAt: g.lastLoudAt } : g;
}

/** RMS sinyal waktu (byte 0..255, tengah 128) → 0..1. */
export function rmsOf(buf: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
  return buf.length ? Math.sqrt(sum / buf.length) : 0;
}

/** Level 0..5 untuk meter mikrofon (dibulatkan agar render jarang). */
export const levelStep = (rms: number) => Math.max(0, Math.min(5, Math.round(rms / 0.02)));

/** Hook: `speaking` & `level` (0..5) dari stream; null/disabled → diam. Diperbarui ±20×/dtk, render hanya saat berubah. */
export function useVoiceLevel(stream: MediaStream | null, enabled = true) {
  const [state, setState] = useState({ speaking: false, level: 0 });
  useEffect(() => {
    if (!stream || !enabled || stream.getAudioTracks().length === 0 || typeof AudioContext === "undefined") { setState({ speaking: false, level: 0 }); return; }
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an); // tidak ke destination: pemutaran suara tetap lewat elemen <audio>
    const buf = new Uint8Array(an.fftSize);
    let gate: VoiceGate = { speaking: false, lastLoudAt: 0 };
    let last = { speaking: false, level: 0 };
    const t = setInterval(() => {
      an.getByteTimeDomainData(buf);
      const rms = rmsOf(buf);
      gate = gateVoice(gate, rms, performance.now());
      const next = { speaking: gate.speaking, level: levelStep(rms) };
      if (next.speaking !== last.speaking || next.level !== last.level) { last = next; setState(next); }
    }, 50);
    void ctx.resume().catch(() => undefined);
    return () => { clearInterval(t); src.disconnect(); void ctx.close().catch(() => undefined); };
  }, [stream, enabled]);
  return state;
}
