import { useEffect, useState } from "react";

export interface IdleLife { blink: boolean; gaze: { x: number; y: number } }

const between = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * "Kehidupan" wajah: kedip tiap ±2 dtk (1,6–2,8; kadang ganda) dan pandangan melayang halus.
 * enabled=false (prefers-reduced-motion / tidur): tanpa timer, mata diam.
 */
export function useIdleLife(enabled: boolean): IdleLife {
  const [blink, setBlink] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!enabled) {
      setBlink(false);
      setGaze({ x: 0, y: 0 });
      return;
    }
    let blinkTimer: ReturnType<typeof setTimeout>;
    let openTimer: ReturnType<typeof setTimeout>;
    let gazeTimer: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      blinkTimer = setTimeout(() => {
        setBlink(true);
        openTimer = setTimeout(() => {
          setBlink(false);
          if (Math.random() < 0.2) { // kedip ganda
            openTimer = setTimeout(() => { setBlink(true); openTimer = setTimeout(() => { setBlink(false); scheduleBlink(); }, 110); }, 140);
          } else scheduleBlink();
        }, 120);
      }, between(1600, 2800));
    };
    const scheduleGaze = () => {
      gazeTimer = setTimeout(() => {
        setGaze(Math.random() < 0.4 ? { x: 0, y: 0 } : { x: between(-0.5, 0.5), y: between(-0.3, 0.3) });
        scheduleGaze();
      }, between(1400, 3200));
    };
    scheduleBlink();
    scheduleGaze();
    return () => { clearTimeout(blinkTimer); clearTimeout(openTimer); clearTimeout(gazeTimer); };
  }, [enabled]);

  return { blink, gaze };
}
