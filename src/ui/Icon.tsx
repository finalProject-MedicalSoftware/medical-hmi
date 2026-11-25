/**
 * Ikon garis SVG (24×24, stroke = currentColor). Pengganti emoji/glyph: tampil sama di semua tablet
 * (tidak bergantung font emoji perangkat) dan mengikuti warna teks.
 */
export type IconName =
  | "sun" | "link" | "face" | "camera" | "phone" | "phoneDown" | "cross" | "play" | "lock" | "info" | "volume" | "speech"
  | "eye" | "sparkle" | "flag" | "list" | "check" | "circle" | "hand" | "bell" | "stethoscope" | "heart" | "close" | "alert" | "battery" | "map" | "pin" | "wheel" | "power";

const P: Record<IconName, string> = {
  sun: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  face: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01",
  camera: "M4 8h3l2-2.5h6L17 8h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  phone: "M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z",
  phoneDown: "M3 14.5c5-4.7 13-4.7 18 0l-2.3 2.3a1 1 0 0 1-1.3.1l-2.1-1.6a1 1 0 0 1-.4-.8v-2a11 11 0 0 0-5.8 0v2a1 1 0 0 1-.4.8l-2.1 1.6a1 1 0 0 1-1.3-.1z",
  cross: "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z",
  play: "M8 5v14l11-7z",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01",
  volume: "M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11",
  speech: "M4 5h16v11H9l-5 4z",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  sparkle: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  check: "M4.5 12.5l5 5 10-11",
  circle: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
  // telapak terbuka dengan garis gerak (lambaian)
  hand: "M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10.5V4.5a1.5 1.5 0 0 1 3 0V11M15 11V6.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.8-2.4L3.5 15a1.5 1.5 0 0 1 2.3-1.9L9 15.5V8a1.5 1.5 0 0 1 3 0M20.5 3.5l1.5-1M21.5 7l1.5.3",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0M12 3v2",
  stethoscope: "M6 3v6a4 4 0 0 0 8 0V3M10 13v3a5 5 0 0 0 10 0v-2M20 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 3h2M13 3h2",
  close: "M6 6l12 12M18 6 6 18",
  alert: "M12 3.5 2.5 20h19zM12 10v4.5M12 17.5h.01",
  battery: "M3 8h15v8H3zM21 11v2M6 11v2",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14",
  pin: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  wheel: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 4v6M12 14v6M4 12h6M14 12h6",
  power: "M12 3v8M7 6.3a7 7 0 1 0 10 0",
  heart: "M12 20s-7.5-4.6-9.2-9.2C1.6 7.3 4 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4 20 4 22.4 7.3 21.2 10.8 19.5 15.4 12 20 12 20z",
};
const FILLED = new Set<IconName>(["phone", "phoneDown", "cross", "play", "sparkle", "heart"]);

export function Icon({ name, size = "1em", strokeWidth = 2, title }: { name: IconName; size?: number | string; strokeWidth?: number; title?: string }) {
  const filled = FILLED.has(name);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden={title ? undefined : true} role={title ? "img" : undefined}
      fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      style={{ display: "inline-block", verticalAlign: "-0.15em", flex: "none" }}>
      {title && <title>{title}</title>}
      <path d={P[name]} />
    </svg>
  );
}

/** Path ikon mentah (untuk digambar ke canvas, mis. tekstur 3D). */
export const ICON_PATHS = P;
export const ICON_FILLED = FILLED;
