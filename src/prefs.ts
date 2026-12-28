import { useCallback, useState } from "react";

/** Preferensi perangkat (tersimpan lokal). PIN (bawaan 1234) opsional: nonaktif sampai dinyalakan di Pengaturan > Keamanan. */
export interface Prefs { brightness: number; volume: number; voiceVolume: number; blinkEverySec: number; pin: string; pinEnabled: boolean; voiceOn: boolean; voiceRate: number; flipCamera: boolean; waveSensitivity: "low" | "mid" | "high"; timeOfDay: "auto" | "day" | "night"; sfxOn: boolean; sfxVolume: number;
  /** Gelang dipindai sekali lagi = obat sudah diambil, robot berangkat. */ rescanPickup: boolean;
  /** Perawat dipanggil tetapi tidak menanggapi: robot membawa obat kembali. */ autoReturn: boolean }
export const DEFAULT_PREFS: Prefs = { brightness: 100, volume: 80, voiceVolume: 100, blinkEverySec: 2.4, pin: "1234", pinEnabled: false, voiceOn: true, voiceRate: 0.75, flipCamera: false, waveSensitivity: "mid", timeOfDay: "auto", sfxOn: true, sfxVolume: 70, rescanPickup: false, autoReturn: false };
const KEY = "nevo-hmi-prefs";

export function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>;
    // 0.95 / 0.82 = default lama (terlalu cepat); anggap belum pernah diatur dan pakai default baru yang lebih pelan
    if (raw.voiceRate === 0.95 || raw.voiceRate === 0.82) delete raw.voiceRate;
    const p = { ...DEFAULT_PREFS, ...raw };
    return { ...p, brightness: Math.min(100, Math.max(10, Number(p.brightness) || 100)), blinkEverySec: Math.min(10, Math.max(1, Number(p.blinkEverySec) || 2.4)), pin: /^\d{4}$/.test(String(p.pin)) ? String(p.pin) : DEFAULT_PREFS.pin, voiceRate: Math.min(1.4, Math.max(0.6, Number(p.voiceRate) || DEFAULT_PREFS.voiceRate)), pinEnabled: p.pinEnabled === true, voiceOn: p.voiceOn !== false, flipCamera: p.flipCamera === true, waveSensitivity: ["low", "mid", "high"].includes(p.waveSensitivity) ? p.waveSensitivity : "mid", timeOfDay: ["auto", "day", "night"].includes(p.timeOfDay) ? p.timeOfDay : "auto", sfxOn: p.sfxOn !== false, rescanPickup: p.rescanPickup === true, autoReturn: p.autoReturn === true, sfxVolume: Math.min(100, Math.max(0, Number.isFinite(Number(p.sfxVolume)) ? Number(p.sfxVolume) : 70)) };
  } catch { return DEFAULT_PREFS; }
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((p) => { const n = { ...p, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* abaikan */ } return n; });
  }, []);
  return [prefs, update];
}
