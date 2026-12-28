import { Capacitor, registerPlugin } from "@capacitor/core";

/** Jembatan ke fitur perangkat Android (APK Capacitor). Di browser semua fungsi no-op. */
export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

/** Kecerahan layar asli tablet (10..100). Mengembalikan true bila diterapkan ke perangkat. */
export async function setDeviceBrightness(pct: number): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const { ScreenBrightness } = await import("@capacitor-community/screen-brightness");
    await ScreenBrightness.setBrightness({ brightness: Math.min(1, Math.max(0.1, pct / 100)) });
    return true;
  } catch { return false; }
}

/** Layar tetap menyala selama HMI berjalan (robot kiosk). */
export async function keepScreenOn(): Promise<void> {
  if (!isNative()) return;
  try { const { KeepAwake } = await import("@capacitor-community/keep-awake"); await KeepAwake.keepAwake(); } catch { /* abaikan */ }
}

/** Mode kiosk Android (KioskPlugin.java). `available` hanya true bila tablet sudah dijadikan milik aplikasi lewat ADB. */
export interface KioskState { available: boolean; locked: boolean }
const Kiosk = registerPlugin<{ status(): Promise<KioskState>; lock(): Promise<KioskState>; unlock(): Promise<KioskState> }>("Kiosk");
export async function kiosk(action: "status" | "lock" | "unlock"): Promise<KioskState | null> {
  if (!isNative()) return null;
  try { return await Kiosk[action](); } catch { return null; }
}
