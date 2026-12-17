import { isNative } from "../native";
import { EMPTY } from "../ui/empty";

/**
 * Penyimpanan tablet untuk sambungan (kontrak hmi.md §10.4):
 * - APK: @capacitor/preferences (SharedPreferences milik aplikasi, tidak terbaca aplikasi lain).
 * - Browser (pengembangan): token perangkat hanya di sessionStorage (hilang saat tab ditutup),
 *   nilai non-rahasia (config, instance_id) di localStorage.
 * Token tidak pernah dicatat ke log; tampilkan hanya `maskToken`.
 */

const KEY_TOKEN = "nevo-hmi-device-token";
const KEY_INSTANCE = "nevo-hmi-instance-id";
export const KEY_CONFIG = "nevo-hmi-link";

// Jangan mengembalikan proxy plugin langsung dari fungsi async: JS memanggil `.then` pada proxy itu,
// Capacitor menganggapnya panggilan native ("Preferences.then() is not implemented on android"),
// dan promise tidak pernah selesai, sehingga identitas tablet tak pernah siap. Bungkus dalam objek.
async function prefs() { const m = await import("@capacitor/preferences"); return { p: m.Preferences }; }

async function get(key: string, secret: boolean): Promise<string | null> {
  if (isNative()) { try { return (await (await prefs()).p.get({ key })).value; } catch { return null; } }
  try { return (secret ? sessionStorage : localStorage).getItem(key); } catch { return null; }
}
async function set(key: string, value: string | null, secret: boolean): Promise<void> {
  if (isNative()) {
    try { const { p } = await prefs(); if (value === null) await p.remove({ key }); else await p.set({ key, value }); } catch { /* abaikan */ }
    return;
  }
  try { const s = secret ? sessionStorage : localStorage; if (value === null) s.removeItem(key); else s.setItem(key, value); } catch { /* abaikan */ }
}

export const loadDeviceToken = () => get(KEY_TOKEN, true);
export const saveDeviceToken = (t: string | null) => set(KEY_TOKEN, t, true);

/** 4 karakter awal saja (aturan 7). */
export const maskToken = (t: string | null | undefined) => (t ? `${t.slice(0, 4)}••••` : EMPTY);

function newId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** UUID tetap per instalasi: dipakai gateway membedakan "tablet ini tersambung ulang" dari "perangkat lain". */
export async function loadInstanceId(): Promise<string> {
  const have = await get(KEY_INSTANCE, false);
  if (have && /^[A-Za-z0-9._-]{8,100}$/.test(have)) return have;
  const id = newId();
  await set(KEY_INSTANCE, id, false);
  return id;
}
