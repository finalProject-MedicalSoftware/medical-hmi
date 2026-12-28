import type { LinkStatus, Transport } from "./robotLink";

/** Nama robot untuk pasien dan perawat. ID teknis (mis. dari Koneksi) hanya tampil di Koneksi dan Diagnostik. */
export const ROBOT_NAME = "NEVO";

/** Denyut gateway tiap 15 dtk; lewat dua denyut lebih tanpa kabar, robot dianggap tidak tersambung. */
export const PRESENCE_TTL_MS = 40_000;

/**
 * Kapan robot terakhir terlihat tersambung (null = tidak tersambung). Gateway tidak mengirim apa pun untuk robot yang
 * mati, jadi "belum ada kabar" harus dibaca sebagai belum tersambung, bukan tersambung.
 */
export function robotSeen(prev: number | null, frame: { code: string; data: Record<string, unknown> }, robotId: string, now: number): number | null {
  if (frame.code !== "ROBOT_PRESENCE" || frame.data.robot_id !== robotId) return prev;
  return frame.data.online === true ? now : null;
}

/** Sesi gateway hanya berarti tablet sampai ke server. Jalur lokal/USB langsung ke robot, jadi sesinya cukup sebagai bukti. */
export function isRobotOnline(transport: Transport, status: LinkStatus, seenAt: number | null, now: number): boolean {
  if (status !== "session") return false;
  if (transport === "local" || transport === "usb") return true;
  return transport === "gateway" && seenAt !== null && now - seenAt < PRESENCE_TTL_MS;
}
