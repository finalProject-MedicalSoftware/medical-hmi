import { useEffect, useState } from "react";

export interface IdleLife { blink: boolean; gaze: { x: number; y: number } }

const between = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * "Kehidupan" wajah: kedip acak 3–6 dtk dan pandangan melayang halus.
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
        openTimer = setTimeout(() => { setBlink(false); scheduleBlink(); }, 130);
      }, between(3000, 6000));
    };
    const scheduleGaze = () => {
      gazeTimer = setTimeout(() => {
        setGaze(Math.random() < 0.4 ? { x: 0, y: 0 } : { x: between(-0.35, 0.35), y: between(-0.2, 0.2) });
        scheduleGaze();
      }, between(2500, 5000));
    };
    scheduleBlink();
    scheduleGaze();
    return () => { clearTimeout(blinkTimer); clearTimeout(openTimer); clearTimeout(gazeTimer); };
  }, [enabled]);

  return { blink, gaze };
}
