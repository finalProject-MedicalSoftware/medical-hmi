import { useEffect, useState } from "react";

/**
 * Suasana layar pagi/malam (satu preferensi `timeOfDay` untuk kamar 3D, wajah Lentera, layar Bersiap & Memetakan).
 * "auto" mengikuti jam tablet: 18.00–05.59 = malam.
 */
export type TimeOfDay = "auto" | "day" | "night";
export const isNightHour = (h: number) => h >= 18 || h < 6;
export const resolveNight = (tod: TimeOfDay, hour = new Date().getHours()) => (tod === "night" ? true : tod === "day" ? false : isNightHour(hour));

/** Malam atau tidak, diperiksa ulang tiap menit saat "auto". */
export function useNight(tod: TimeOfDay): boolean {
  const [night, setNight] = useState(() => resolveNight(tod));
  useEffect(() => {
    setNight(resolveNight(tod));
    if (tod !== "auto") return;
    const id = setInterval(() => setNight(resolveNight(tod)), 60_000);
    return () => clearInterval(id);
  }, [tod]);
  return night;
}
