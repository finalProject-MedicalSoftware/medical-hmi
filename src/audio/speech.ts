/** Teks tampilan -> teks ucapan Indonesia (satuan, pecahan, desimal). Murni, diuji. */

const UNIT_WORDS: [RegExp, string][] = [
  [/\bmcg\b/gi, "mikrogram"], [/\bmg\b/gi, "miligram"], [/\bml\b/gi, "mililiter"], [/\bIU\b/g, "unit"], [/\bgr?\b/gi, "gram"], [/\biu\b/g, "unit"],
];

export function speakable(text: string): string {
  let t = text.replace(/\s+/g, " ").trim();
  t = t.replace(/(\d)([A-Za-z])/g, "$1 $2");                       // 500mg -> 500 mg
  t = t.replace(/([A-Za-z])\/([A-Za-z])/g, "$1 per $2");            // IU/ml -> IU per ml
  t = t.replace(/(\d+) 1\/2\b/g, "$1 setengah").replace(/(\d+) 1\/4\b/g, "$1 seperempat").replace(/(\d+) 3\/4\b/g, "$1 tiga perempat");
  t = t.replace(/\b1\/2\b/g, "setengah").replace(/\b1\/4\b/g, "seperempat").replace(/\b3\/4\b/g, "tiga perempat");
  t = t.replace(/(\d)[.,](\d)/g, "$1 koma $2");
  t = t.replace(/%/g, " persen").replace(/×/g, " kali ");
  for (const [re, w] of UNIT_WORDS) t = t.replace(re, w);
  t = t.replace(/-/g, " ").replace(/\s+/g, " ").trim();
  return t;
}

/** Perkiraan lama ucapan (ms) pada kecepatan normal: dipakai agar tiap langkah tampil cukup lama. */
export function estimateSpeechMs(text: string, rate = 0.95): number {
  const chars = speakable(text).length;
  return Math.round((chars * 72) / rate + 500);
}
