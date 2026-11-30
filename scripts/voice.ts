/**
 * Klip suara robot (jalankan lewat `npm run voice -- <perintah>`):
 *   script [--missing]        → tulis rekaman/elevenlabs-script-N.txt: semua kalimat berurutan dipisah <break>, dibagi per ±4.500 karakter
 *                               (tempel tiap bagian di web ElevenLabs dengan SATU suara & pengaturan yang sama, unduh MP3 berurutan)
 *   (rekaman tanpa jeda <break>: python3 scripts/align.py <mp3> <skrip> ... lalu split --tempo=1 --cuts=rekaman/cuts.json)
 *   split <file.mp3...> [--missing] [--tempo=0.85] [--skip="A.|B."] → perlambat (nada tetap), potong hasil ElevenLabs (urutan file = urutan bagian) jadi klip per kalimat (.m4a, macOS `afconvert`), lalu manifest
 *   check                     → kalimat yang belum punya klip + klip yatim (tidak dipakai lagi)
 *   list                      → tulis rekaman/phrases.csv (id, teks layar, teks diucapkan)
 *   manifest                  → pindai public/voice lalu tulis manifest.json (dipakai HMI)
 *   gen <elevenlabs|azure|google> [--force] → buat klip yang belum ada lewat API, lalu manifest
 * Kunci API hanya dari env / .env (tidak pernah di kode, tidak dicetak utuh ke log).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { allPhrases, clipId, phraseKey } from "../src/audio/phrases";
import { speakable } from "../src/audio/speech";

const DIR = "public/voice";
/** Bahan kerja rekaman (skrip, MP3 unduhan): di-gitignore, tidak ikut build. */
const WORK = "rekaman";
mkdirSync(DIR, { recursive: true });
mkdirSync(WORK, { recursive: true });

function loadEnv() {
  if (!existsSync(".env")) return;
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const need = (k: string) => { const v = process.env[k]; if (!v) { console.error(`Env ${k} belum diisi (.env).`); process.exit(1); } return v; };
const mask = (v: string) => `${v.slice(0, 4)}…`;
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const allList = allPhrases();
const hasClip = (p: string) => ["m4a", "mp3", "wav"].some((x) => existsSync(`${DIR}/${clipId(p)}.${x}`));
/** --missing: hanya kalimat yang BELUM punya klip (untuk menambah rekaman tanpa mengulang semua). Skrip & split memakai daftar yang sama. */
const missingOnly = process.argv.includes("--missing");
/** --skip="Kalimat A.|Kalimat B." : kalimat yang tidak ada di rekaman (mis. ElevenLabs menggabungkannya) → dilewati, rekam ulang dengan --missing. */
const skipArg = process.argv.find((a) => a.startsWith("--skip="))?.slice(7);
const skip = new Set((skipArg ?? "").split("|").map((x) => x.trim()).filter(Boolean).map(phraseKey));
const phrases = (missingOnly ? allList.filter((p) => !hasClip(p)) : allList).filter((p) => !skip.has(phraseKey(p)));
/** Tempo klip (1 = asli). Bawaan 0,85 = 15% lebih pelan dari hasil ElevenLabs, nada tetap (scripts/tempo.swift). */
/** --align: potong dengan mencocokkan panjang kalimat (untuk rekaman tanpa jeda 1,5 dtk). --ref=<folder klip lama> = acuan panjang. */
const ALIGN = process.argv.includes("--align");
/** --cuts=<json>: batas hasil penjajaran eksternal (scripts/align.py): [{cuts: [[mulaiCelahDtk, akhirCelahDtk], ...]}] per berkas. */
const CUTS = process.argv.find((a) => a.startsWith("--cuts="))?.slice(7);
const REF = process.argv.find((a) => a.startsWith("--ref="))?.slice(6);
const TEMPO = Number(process.argv.find((a) => a.startsWith("--tempo="))?.slice(8) ?? process.env.VOICE_TEMPO ?? 0.85);

function writeList() {
  const rows = ["id,teks_layar,teks_diucapkan", ...phrases.map((p) => `${clipId(p)}.mp3,"${p.replace(/"/g, '""')}","${speakable(p).replace(/"/g, '""')}"`)];
  writeFileSync(`${WORK}/phrases.csv`, rows.join("\n"));
  console.log(`${phrases.length} frasa → ${WORK}/phrases.csv`);
}

function writeManifest() {
  const have = new Set(readdirSync(DIR));
  const m: Record<string, string> = {};
  // selalu SEMUA kalimat (bukan hanya --missing): manifest parsial membuat klip lain tidak terpakai
  for (const p of allList) {
    // klip TERBARU yang dipakai (rekaman ulang .mp3 menggantikan .m4a lama tanpa harus menghapusnya)
    const f = ["m4a", "mp3", "wav"].map((x) => `${clipId(p)}.${x}`).filter((x) => have.has(x))
      .sort((a, b) => statSync(`${DIR}/${b}`).mtimeMs - statSync(`${DIR}/${a}`).mtimeMs)[0];
    if (f) m[phraseKey(p)] = f;
  }
  writeFileSync(`${DIR}/manifest.json`, JSON.stringify(m, null, 1));
  console.log(`manifest: ${Object.keys(m).length}/${allList.length} frasa punya klip`);
}

async function synth(provider: string, text: string): Promise<Buffer> {
  const say = speakable(text);
  if (provider === "elevenlabs") {
    const key = need("ELEVENLABS_API_KEY"), voice = need("ELEVENLABS_VOICE_ID");
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: say, model_id: process.env.ELEVENLABS_MODEL ?? "eleven_multilingual_v2",
        // tempo pasien lansia: pelan (0.75 = acuan CLIP_RATE di useVoice), stabil, tanpa gaya "iklan"
        voice_settings: { stability: Number(process.env.ELEVENLABS_STABILITY ?? 0.6), similarity_boost: 0.75, style: Number(process.env.ELEVENLABS_STYLE ?? 0), use_speaker_boost: true, speed: Number(process.env.ELEVENLABS_SPEED ?? 0.75) } }),
    });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status} (key ${mask(key)}): ${(await r.text()).slice(0, 200)}`);
    return Buffer.from(await r.arrayBuffer());
  }
  if (provider === "azure") {
    const key = need("AZURE_SPEECH_KEY"), region = need("AZURE_SPEECH_REGION");
    const voice = process.env.AZURE_VOICE ?? "id-ID-GadisNeural", rate = process.env.AZURE_RATE ?? "-10%";
    const ssml = `<speak version="1.0" xml:lang="id-ID"><voice name="${voice}"><prosody rate="${rate}">${esc(say)}</prosody></voice></speak>`;
    const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST", headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3", "User-Agent": "hmi-voice-gen" }, body: ssml,
    });
    if (!r.ok) throw new Error(`Azure ${r.status} (key ${mask(key)}): ${(await r.text()).slice(0, 200)}`);
    return Buffer.from(await r.arrayBuffer());
  }
  if (provider === "google") {
    const key = need("GOOGLE_TTS_API_KEY");
    const r = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
      body: JSON.stringify({ input: { text: say }, voice: { languageCode: "id-ID", name: process.env.GOOGLE_VOICE ?? "id-ID-Wavenet-A" },
        audioConfig: { audioEncoding: "MP3", speakingRate: Number(process.env.GOOGLE_RATE ?? 0.9) } }),
    });
    if (!r.ok) throw new Error(`Google ${r.status} (key ${mask(key)}): ${(await r.text()).slice(0, 200)}`);
    return Buffer.from(((await r.json()) as { audioContent: string }).audioContent, "base64");
  }
  throw new Error(`provider tidak dikenal: ${provider} (elevenlabs | azure | google)`);
}

/** Samakan kerasnya semua klip (−14 LUFS) + ekor hening 0,25 dtk, bila ffmpeg terpasang (brew install ffmpeg). */
function normalize(file: string) {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { return; }
  const tmp = `${file}.tmp.mp3`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-af", "acompressor=threshold=-24dB:ratio=3:attack=5:release=120:makeup=2,loudnorm=I=-14:TP=-1.5:LRA=7,apad=pad_dur=0.25", "-ar", "44100", "-b:a", "128k", tmp]);
  rmSync(file); writeFileSync(file, readFileSync(tmp)); rmSync(tmp);
}

async function gen(provider: string, force: boolean) {
  let made = 0, skipped = 0;
  for (const p of phrases) {
    const out = `${DIR}/${clipId(p)}.mp3`;
    if (existsSync(out) && !force) { skipped++; continue; }
    try { writeFileSync(out, await synth(provider, p)); normalize(out); made++; process.stdout.write(`\r${made} dibuat`); }
    catch (e) { console.error(`\ngagal "${p}": ${(e as Error).message}`); if (/ 40[123] /.test(String(e))) process.exit(1); }
    await new Promise((r) => setTimeout(r, 250)); // ramah rate limit
  }
  console.log(`\nselesai: ${made} dibuat, ${skipped} sudah ada`);
  writeManifest();
}

/** Bagian skrip untuk ElevenLabs (web): satu kalimat per baris + jeda 1,5 dtk; tiap bagian ≤ ±4.500 karakter. */
const CHUNK = 4500;
function chunks(): string[][] {
  const out: string[][] = [[]];
  let n = 0;
  for (const p of phrases) {
    const len = speakable(p).length + 25;
    if (n + len > CHUNK && out[out.length - 1].length) { out.push([]); n = 0; }
    out[out.length - 1].push(p); n += len;
  }
  return out;
}
function writeScript() {
  for (const f of readdirSync(WORK)) if (/^elevenlabs-script(-\d+)?\.txt$/.test(f)) rmSync(`${WORK}/${f}`);
  const parts = chunks();
  parts.forEach((ps, i) => {
    const body = ps.map((p) => speakable(p)).join(' <break time="1.5s" />\n');
    writeFileSync(`${WORK}/elevenlabs-script-${i + 1}.txt`, body + "\n");
    console.log(`bagian ${i + 1}: ${ps.length} kalimat, ${body.length} karakter → ${WORK}/elevenlabs-script-${i + 1}.txt  (simpan MP3 sebagai ${WORK}/bagian-${i + 1}.mp3)`);
  });
  writeList();
  console.log(`total ${phrases.length} kalimat. Setelah unduh: npm run voice -- split ${parts.map((_, i) => `${WORK}/bagian-${i + 1}.mp3`).join(" ")}${missingOnly ? " --missing" : ""}`);
}

function check() {
  const want = new Set(allList.map((p) => clipId(p)));
  const miss = allList.filter((p) => !hasClip(p));
  const orphan = readdirSync(DIR).filter((f) => /\.(m4a|mp3|wav)$/.test(f) && !want.has(f.replace(/\.(m4a|mp3|wav)$/, "")));
  console.log(`${allList.length - miss.length}/${allList.length} kalimat punya klip`);
  if (miss.length) console.log(`belum direkam (${miss.length}):\n  ${miss.join("\n  ")}`);
  if (orphan.length) console.log(`klip yatim (${orphan.length}, pindahkan ke _to_delete/):\n  ${orphan.join("\n  ")}`);
  if (miss.length || orphan.length) process.exitCode = 1;
}

/** Baca WAV PCM 16-bit mono hasil afconvert. */
function readWav(file: string): { rate: number; pcm: Int16Array } {
  const b = readFileSync(file);
  let o = 12, rate = 44100;
  while (o < b.length - 8) {
    const id = b.toString("ascii", o, o + 4), size = b.readUInt32LE(o + 4);
    if (id === "fmt ") rate = b.readUInt32LE(o + 12);
    if (id === "data") return { rate, pcm: new Int16Array(b.buffer.slice(b.byteOffset + o + 8, b.byteOffset + o + 8 + size)) };
    o += 8 + size + (size % 2);
  }
  throw new Error(`WAV tanpa data: ${file}`);
}
function writeWav(file: string, rate: number, pcm: Int16Array) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.byteLength, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.byteLength, 40);
  writeFileSync(file, Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)]));
}

/**
 * Potong rekaman panjang jadi N klip (N = jumlah kalimat skrip): ambil N-1 jeda hening TERPANJANG sebagai batas
 * (jeda <break> 1,5 dtk jauh lebih panjang dari jeda alami dalam kalimat), lalu rapikan hening di tiap ujung.
 */
function split(files: string[]) {
  if (!files.length) { console.error("pakai: npm run voice -- split rekaman/bagian-1.mp3 [rekaman/bagian-2.mp3 ...] [--missing]"); process.exit(1); }
  const tmp = mkdtempSync(join(tmpdir(), "voice-"));
  try {
    let rate = 44100;
    const parts: Int16Array[] = [];
    for (const f of files) {
      const out = join(tmp, `in-${parts.length}.wav`);
      execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@44100", "-c", "1", resolve(f), out]);
      if (TEMPO !== 1) {
        // perlambat seluruh rekaman sekali (jeda ikut memanjang, jadi pemotongan tetap sama), lalu kembali ke PCM 16-bit
        const bin = join(tmp, "tempo");
        if (!existsSync(bin)) execFileSync("swiftc", ["-O", resolve("scripts/tempo.swift"), "-o", bin], { stdio: "inherit" });
        const slow = join(tmp, `slow-${parts.length}.wav`);
        execFileSync(bin, [out, slow, String(TEMPO)]);
        execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@44100", "-c", "1", slow, out]);
      }
      const w = readWav(out); rate = w.rate; parts.push(w.pcm);
      parts.push(new Int16Array(Math.round(rate * 1.5))); // file berikutnya = batas kalimat juga
    }
    const pcm = new Int16Array(parts.reduce((a, p) => a + p.length, 0));
    let off = 0; for (const p of parts) { pcm.set(p, off); off += p.length; }

    const win = Math.round(rate * 0.01); // 10 ms
    const rms: number[] = [];
    for (let i = 0; i + win <= pcm.length; i += win) { let e = 0; for (let j = 0; j < win; j++) e += pcm[i + j] ** 2; rms.push(Math.sqrt(e / win)); }
    const peak = Math.max(...rms);
    const thr = Math.max(peak * 0.02, 60);
    const loud = rms.map((v) => v > thr);
    const first = loud.indexOf(true), last = loud.lastIndexOf(true);
    const runs: { a: number; b: number }[] = [];
    for (let i = first; i <= last; i++) {
      if (loud[i]) continue;
      let j = i; while (j <= last && !loud[j]) j++;
      runs.push({ a: i, b: j }); i = j;
    }
    const need = phrases.length - 1;
    if (CUTS) {
      const spec = JSON.parse(readFileSync(CUTS, "utf8")) as { cuts: [number, number][] }[];
      const fr = Math.round(1 / 0.01), out: { a: number; b: number }[] = [];
      let off = 0;
      spec.forEach((f, i) => {
        for (const [a, b] of f.cuts) out.push({ a: off + Math.round(a * fr), b: off + Math.round(b * fr) });
        const len = Math.floor(parts[i * 2].length / win);
        let e = off + len - 1; while (e > off && !loud[e]) e--;
        off += len + Math.floor(parts[i * 2 + 1].length / win);
        if (i < spec.length - 1) { let nb = off; while (nb < loud.length && !loud[nb]) nb++; out.push({ a: e + 1, b: nb }); }
      });
      if (out.length !== need) { console.error(`cuts ${out.length} ≠ ${need}`); process.exit(1); }
      emit(out, first, last);
      writeManifest();
      return;
    }
    if (ALIGN) {
      // --align: rekaman tanpa jeda <break> → batas dipilih dengan mencocokkan panjang tiap kalimat (lihat alignCuts)
      const cutsA = alignCuts(rms, thr, first, last, parts, rate, win);
      emit(cutsA.map((c) => ({ a: c.a, b: c.b })), first, last);
      return;
    }
    if (runs.length < need) { console.error(`hanya ${runs.length + 1} potongan suara terdeteksi, butuh ${phrases.length}. Pastikan semua kalimat skrip ikut tergenerate.`); process.exit(1); }
    const cuts = [...runs].sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, need).sort((x, y) => x.a - y.a);
    const weakest = Math.min(...cuts.map((c) => c.b - c.a)) * 10, nextGap = runs.length > need ? [...runs].sort((x, y) => (y.b - y.a) - (x.b - x.a))[need] : null;
    emit(cuts, first, last);
    console.log(`\njeda pemisah terpendek ${weakest} ms${nextGap ? `; jeda non-pemisah terpanjang ${(nextGap.b - nextGap.a) * 10} ms` : ""}.`);
    if (nextGap && (nextGap.b - nextGap.a) * 10 > weakest * 0.7) console.warn("PERINGATAN: jeda pemisah dan jeda dalam kalimat mirip panjangnya, cek urutan klip (dengarkan beberapa).");
    writeManifest();
    function emit(cuts: { a: number; b: number }[], first: number, last: number) {
    const bounds = [first, ...cuts.flatMap((c) => [c.a, c.b]), last + 1];
    const pad = Math.round(0.12 / 0.01), tail = Math.round(0.2 / 0.01);
    console.log("no  durasi  kalimat");
    for (let k = 0; k < phrases.length; k++) {
      // jeda pendek (ElevenLabs kadang mengabaikan <break>): awalan/ekor maks. setengah jeda agar tidak memuat kalimat tetangga
      const before = k > 0 ? bounds[k * 2] - bounds[k * 2 - 1] : Infinity, after = k < phrases.length - 1 ? bounds[k * 2 + 2] - bounds[k * 2 + 1] : Infinity;
      const s0 = Math.max(0, bounds[k * 2] - Math.min(pad, Math.floor(before / 2))) * win, s1 = Math.min(rms.length, bounds[k * 2 + 1] + Math.min(tail, Math.floor(after / 2))) * win;
      const seg = pcm.slice(s0, s1);
      // fade 15 ms agar tidak "klik"
      const fade = Math.round(rate * 0.015);
      for (let i = 0; i < fade && i < seg.length; i++) { seg[i] = Math.round(seg[i] * (i / fade)); seg[seg.length - 1 - i] = Math.round(seg[seg.length - 1 - i] * (i / fade)); }
      const id = clipId(phrases[k]);
      const wav = join(tmp, `${id}.wav`);
      writeWav(wav, rate, seg);
      execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "96000", wav, `${DIR}/${id}.m4a`]);
      console.log(`${String(k + 1).padStart(2)}  ${(seg.length / rate).toFixed(2)}s  ${phrases[k]}`);
    }
    if (ALIGN) writeManifest();
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** Perkiraan panjang relatif tiap kalimat: dari klip lama (--ref) bila ada, selain itu jumlah suku kata teks yang diucapkan. */
function weights(): number[] {
  const syl = (p: string) => (speakable(p).toLowerCase().match(/[aiueo]+/g) ?? []).length + 0.6 * (p.match(/[,.:?]/g) ?? []).length;
  const ref = REF ? phrases.map((p) => {
    const f = ["m4a", "mp3"].map((x) => `${REF}/${clipId(p)}.${x}`).find(existsSync);
    if (!f) return null;
    const m = execFileSync("afinfo", [f]).toString().match(/estimated duration: ([\d.]+)/);
    return m ? Math.max(0.25, Number(m[1]) - 0.3) : null;
  }) : phrases.map(() => null);
  const ratio = (() => { const r = phrases.map((p, i) => (ref[i] ? ref[i]! / syl(p) : null)).filter((x): x is number => !!x); return r.length ? r.sort((a, b) => a - b)[r.length >> 1] : 0.2; })();
  return phrases.map((p, i) => ref[i] ?? syl(p) * ratio);
}

/**
 * Pemotongan dengan penjajaran (DP): tiap berkas = satu bagian skrip (chunks()), batas kalimat dipilih dari celah hening
 * sehingga panjang tiap potongan paling cocok dengan perkiraan, celah panjang lebih disukai sebagai batas, dan celah panjang
 * di dalam satu kalimat dihukum. Skala kecepatan bicara dikalibrasi ulang beberapa kali.
 */
function alignCuts(rms: number[], thr: number, _first: number, _last: number, files: Int16Array[], rate: number, win: number) {
  const w = weights();
  const groups = chunks().map((g) => g.length);
  if (groups.reduce((a, b) => a + b, 0) !== phrases.length) throw new Error("jumlah kalimat bagian tidak cocok");
  const nFiles = files.length / 2; // parts berisi [audio, hening 1,5 dtk] per berkas
  if (nFiles !== groups.length) { console.error(`butuh ${groups.length} berkas (satu per bagian skrip), dapat ${nFiles}`); process.exit(1); }
  const loud = rms.map((v) => v > thr);
  const out: { a: number; b: number }[] = [];
  let frame = 0, idx = 0;
  for (let f = 0; f < nFiles; f++) {
    const len = Math.floor(files[f * 2].length / win), lo = frame, hi = frame + len; // rentang berkas ini (frame)
    frame += len + Math.floor(files[f * 2 + 1].length / win);
    let s0 = lo; while (s0 < hi && !loud[s0]) s0++;
    let s1 = hi - 1; while (s1 > s0 && !loud[s1]) s1--;
    const gaps: { a: number; b: number }[] = [];
    for (let i = s0; i <= s1; i++) { if (loud[i]) continue; let j = i; while (j <= s1 && !loud[j]) j++; if (j - i >= 4) gaps.push({ a: i, b: j }); i = j; }
    const n = groups[f], ww = w.slice(idx, idx + n);
    const G = gaps.length;
    // prefiks hukuman celah dalam kalimat (kelebihan di atas 250 ms)
    const pen = [0]; for (const g of gaps) pen.push(pen[pen.length - 1] + Math.max(0, g.b - g.a - 25));
    let scale = (s1 - s0) * 0.8 / ww.reduce((a, b) => a + b, 0) / 100; // detik per satuan bobot → frame
    let pick: number[] = [];
    for (let iter = 0; iter < 4; iter++) {
      const exp = ww.map((x) => x * scale * 100);
      const segCost = (k: number, a: number, b: number, gi: number, gj: number) => {
        const d = Math.max(1, b - a);
        const r = Math.log(d / exp[k]);
        return 6 * r * r + 0.08 * (pen[gj] - pen[gi + 1 > gj ? gj : gi + 1]);
      };
      const bonus = (g: { a: number; b: number }) => 0.25 * Math.min(g.b - g.a, 80) / 10;
      // dp[k][j]: kalimat 0..k selesai dengan celah j sebagai batas setelah kalimat k
      const INF = 1e18;
      const dp: Float64Array[] = [], from: Int32Array[] = [];
      for (let k = 0; k < n - 1; k++) {
        dp.push(new Float64Array(G).fill(INF)); from.push(new Int32Array(G).fill(-1));
        for (let j = 0; j < G; j++) {
          if (k === 0) { dp[0][j] = segCost(0, s0, gaps[j].a, -1, j) - bonus(gaps[j]); continue; }
          for (let i = Math.max(0, j - 30); i < j; i++) {
            if (dp[k - 1][i] >= INF) continue;
            const c = dp[k - 1][i] + segCost(k, gaps[i].b, gaps[j].a, i, j) - bonus(gaps[j]);
            if (c < dp[k][j]) { dp[k][j] = c; from[k][j] = i; }
          }
        }
      }
      let best = INF, bj = -1;
      if (n === 1) pick = [];
      else {
        for (let j = 0; j < G; j++) { if (dp[n - 2][j] >= INF) continue; const c = dp[n - 2][j] + segCost(n - 1, gaps[j].b, s1 + 1, j, G); if (c < best) { best = c; bj = j; } }
        pick = []; for (let k = n - 2, j = bj; k >= 0; j = from[k][j], k--) pick.unshift(j);
      }
      const bounds = [s0, ...pick.flatMap((j) => [gaps[j].a, gaps[j].b]), s1 + 1];
      let speech = 0; for (let k = 0; k < n; k++) speech += bounds[k * 2 + 1] - bounds[k * 2];
      scale = speech / ww.reduce((a, b) => a + b, 0) / 100;
    }
    // laporan rasio (potongan jauh dari perkiraan = curiga)
    const bounds = [s0, ...pick.flatMap((j) => [gaps[j].a, gaps[j].b]), s1 + 1];
    for (let k = 0; k < n; k++) { const r = (bounds[k * 2 + 1] - bounds[k * 2]) / (ww[k] * scale * 100); if (r < 0.6 || r > 1.6) console.warn(`  cek: "${phrases[idx + k]}" rasio ${r.toFixed(2)}`); }
    out.push(...pick.map((j) => gaps[j]));
    if (f < nFiles - 1) { let nb = frame; while (nb < loud.length && !loud[nb]) nb++; out.push({ a: s1 + 1, b: nb }); } // batas antar berkas
    idx += n;
  }
  return out;
}

loadEnv();
const [cmd, arg] = process.argv.slice(2);
if (cmd === "list") writeList();
else if (cmd === "script") writeScript();
else if (cmd === "split") split(process.argv.slice(3).filter((a) => !a.startsWith("--")));
else if (cmd === "check") check();
else if (cmd === "manifest") writeManifest();
else if (cmd === "gen") await gen(arg ?? "", process.argv.includes("--force"));
else console.log("pakai: npm run voice -- script [--missing] | split <bagian-1.mp3 ...> [--missing] | check | list | manifest | gen <elevenlabs|azure|google> [--force]");
