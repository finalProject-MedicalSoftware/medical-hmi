import { useEffect, useState } from "react";

export interface IdleLife {
  blink: boolean; gaze: { x: number; y: number }; /** angkat alis sesaat (px), gerak servo ala robot */ browTwitch: number;
  /** Miring kepala (derajat) dan kedip sebelah (-1/1) sesekali: "momen" kecil agar wajah terasa hidup. */
  tilt: number; wink: -1 | 0 | 1;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * "Kehidupan" wajah: kedip kedua mata acak (rata-rata tiap `everySec` detik, selang 0,6x-1,4x; kadang ganda),
 * pandangan melayang halus, dan alis kadang terangkat sesaat (kedutan servo).
 * enabled=false (reduced motion / tidur): tanpa timer, wajah diam.
 */
export function useIdleLife(enabled: boolean, everySec = 2.4): IdleLife {
  const [blink, setBlink] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [browTwitch, setBrowTwitch] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [wink, setWink] = useState<-1 | 0 | 1>(0);

  useEffect(() => {
    if (!enabled) { setBlink(false); setGaze({ x: 0, y: 0 }); setBrowTwitch(0); setTilt(0); setWink(0); return; }
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, fn: () => void) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
    const every = Math.max(0.8, everySec) * 1000;
    const scheduleBlink = () => later(between(every * 0.6, every * 1.4), () => {
      setBlink(true);
      later(130, () => {
        setBlink(false);
        if (Math.random() < 0.15) later(150, () => { setBlink(true); later(120, () => { setBlink(false); scheduleBlink(); }); });
        else scheduleBlink();
      });
    });
    const scheduleGaze = () => later(between(1400, 3200), () => {
      setGaze(Math.random() < 0.4 ? { x: 0, y: 0 } : { x: between(-0.5, 0.5), y: between(-0.3, 0.3) });
      scheduleGaze();
    });
    const scheduleBrow = () => later(between(4000, 9000), () => { setBrowTwitch(between(3, 5)); later(260, () => { setBrowTwitch(0); scheduleBrow(); }); });
    // momen: miring kepala penasaran atau melirik jauh ke samping
    const scheduleMoment = () => later(between(7000, 15000), () => {
      const r = Math.random();
      // tanpa kedip sebelah: keputusan user, kedip selalu dua mata
      if (r < 0.6) { setTilt((Math.random() < 0.5 ? -1 : 1) * between(4, 7)); later(between(1800, 2800), () => { setTilt(0); scheduleMoment(); }); }
      else { const side = Math.random() < 0.5 ? -1 : 1; setGaze({ x: side * 0.95, y: between(-0.1, 0.2) }); later(900, () => { setGaze({ x: -side * 0.9, y: 0 }); later(900, () => { setGaze({ x: 0, y: 0 }); scheduleMoment(); }); }); }
    });
    scheduleBlink(); scheduleGaze(); scheduleBrow(); scheduleMoment();
    return () => { timers.forEach(clearTimeout); timers.clear(); };
  }, [enabled, everySec]);

  return { blink, gaze, browTwitch, tilt, wink };
}
