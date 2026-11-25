import type { Transition, Variants } from "framer-motion";

/** Token gerak bersama (motion design system HMI): satu bahasa easing/durasi agar semua animasi terasa satu video. */
export const EASE = {
  out: [0.16, 1, 0.3, 1] as [number, number, number, number],      // masuk: cepat lalu mengendap
  inOut: [0.65, 0, 0.35, 1] as [number, number, number, number],   // perpindahan / putaran
  in: [0.5, 0, 0.9, 0.4] as [number, number, number, number],      // keluar
  back: [0.34, 1.56, 0.64, 1] as [number, number, number, number], // overshoot halus (easeOutBack)
  anticipate: [0.36, 0, 0.66, -0.56] as [number, number, number, number], // tarik mundur sebelum bergerak
};
export const DUR = {
  fast: 0.18, base: 0.45, slow: 0.8, scene: 0.6,
  /** Kedip & potong cepat (wajah, reduced-motion). */
  blink: 0.07, blinkOpen: 0.14, snap: 0.1, mouth: 0.09,
  /** Reaksi sentuh wajah. */
  tap: 0.55, spark: 0.75, heartFloat: 1.3,
  /** Portal wajah → adegan (buka/tutup) dan layar panggilan. */
  portalOpen: 1.2, portalClose: 0.9, callIn: 0.45,
  /** Detak cincin hitung mundur (linear: satu-satunya gerak linear yang diizinkan). */
  ringTick: 0.7,
} as const;
/** Jeda sebelum gerak (anticipation / urutan satu fokus). */
export const DELAY = { portalOpen: 0.2, faceShrink: 0.45, faceGrow: 0.1 } as const;
/** Lama satu siklus gerak berulang (napas, sapuan, dering) — tempo pelan untuk pasien. */
export const LOOP = {
  breathe: 3.8, breatheEyes: 3.6, sleepBreathe: 5.2, sweep: 2.6, ringWave: 2.4, ringGap: 0.8,
  wiggle: 1.2, wiggleGap: 0.8, badge: 0.9, badgeGap: 1, dots: 1.2, dotStep: 0.2, accent: 1.2,
} as const;
export const SPRING: Record<"soft" | "snap" | "pop" | "bouncy" | "faceSoft" | "faceServo" | "faceLook" | "eyes" | "tilt" | "bubble" | "portal", Transition> = {
  /** Wajah: kelopak/bentuk mata (lembut), alis/mulut (servo kaku ala robot), arah pandang. */
  faceSoft: { type: "spring", stiffness: 190, damping: 24, mass: 0.9 },
  faceServo: { type: "spring", stiffness: 520, damping: 34, mass: 0.55 },
  faceLook: { type: "spring", stiffness: 140, damping: 20, mass: 0.8 },
  eyes: { type: "spring", stiffness: 220, damping: 21, mass: 0.8 },
  /** Miring kepala pelan; gelembung muncul; wajah menyusut ke pojok saat portal terbuka. */
  tilt: { type: "spring", stiffness: 60, damping: 12 },
  bubble: { type: "spring", stiffness: 160, damping: 16 },
  portal: { type: "spring", stiffness: 110, damping: 19, mass: 0.9 },
  soft: { type: "spring", stiffness: 140, damping: 22, mass: 0.9 },
  snap: { type: "spring", stiffness: 420, damping: 32, mass: 0.6 },
  /** Muncul dengan overshoot kecil (ikon, centang, butir obat). */
  pop: { type: "spring", stiffness: 380, damping: 15, mass: 0.7 },
  /** Memantul lebih jelas (penekanan, perhatian). */
  bouncy: { type: "spring", stiffness: 220, damping: 11, mass: 0.8 },
};
/** Jeda antar elemen berurutan (detik): ritme "satu demi satu" khas motion graphic. */
export const STAGGER = { tight: 0.06, base: 0.1, loose: 0.18 } as const;

/** Masuk/keluar adegan: naik + zoom dengan overshoot + blur singkat; keluar cepat ke atas (potongan antar shot). */
export const SCENE_VARIANTS: Variants = {
  initial: { opacity: 0, y: 26, scale: 0.94, filter: "blur(6px)" },
  animate: {
    opacity: 1, y: 0, scale: 1, filter: "blur(0px)",
    transition: {
      opacity: { duration: DUR.base, ease: EASE.out },
      filter: { duration: DUR.base, ease: EASE.out },
      y: SPRING.soft, scale: { type: "spring", stiffness: 200, damping: 17, mass: 0.8 },
    },
  },
  exit: { opacity: 0, y: -18, scale: 1.03, filter: "blur(4px)", transition: { duration: DUR.base * 0.55, ease: EASE.in } },
};

/** Caption per kata: kata muncul berurutan dari bawah (pembuka teks seperti video kinetic typography). */
export const CAPTION_WORDS: Variants = {
  initial: {},
  animate: { transition: { staggerChildren: STAGGER.tight, delayChildren: 0.05 } },
  exit: { opacity: 0, transition: { duration: DUR.fast } },
};
export const CAPTION_WORD: Variants = {
  initial: { opacity: 0, y: "0.55em", rotateX: -50 },
  animate: { opacity: 1, y: 0, rotateX: 0, transition: SPRING.pop },
};
