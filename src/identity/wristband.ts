import { sha256Hex } from "./sha256";

/**
 * Hasil scan gelang → MRN. Gelang SIMRS memuat dua kode:
 *  - Code 128 berisi MRN mentah (dibaca kamera tablet / scanner genggam USB-HID), mis. "SYN-MRN-001";
 *  - QR berisi URL serah-terima `{base}/scan/{mrn}?t=…`, MRN diambil dari path.
 * HMI tidak menyimpan MRN: hanya hash-nya dibandingkan dengan `brief.patient.mrnHash`.
 */
export function mrnFromScan(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const m = /\/scan\/([^/?#\s]+)/.exec(text);
  if (m) {
    try { return decodeURIComponent(m[1]).trim() || null; } catch { return null; }
  }
  if (/^https?:\/\//i.test(text)) return null; // URL lain (bukan gelang)
  return /^[\x20-\x7e]{3,40}$/.test(text) ? text : null;
}

export type ScanVerdict = "match" | "mismatch" | "unreadable";

export function verifyScan(raw: string, mrnHash: string): ScanVerdict {
  const mrn = mrnFromScan(raw);
  if (!mrn) return "unreadable";
  return sha256Hex(mrn) === mrnHash.toLowerCase() ? "match" : "mismatch";
}
