/**
 * Klip suara robot (jalankan lewat `npm run voice -- <perintah>`):
 *   list [--core]             → tulis public/voice/phrases.csv (id, teks yang diucapkan) untuk dibuat manual di ElevenLabs
 *   script [--core]           → tulis public/voice/elevenlabs-script.txt: semua kalimat berurutan dipisah <break> (generate SEKALI di web ElevenLabs)
 *   split <file.mp3...> [--core] → potong hasil ElevenLabs jadi klip per kalimat (.m4a, butuh macOS `afconvert`), lalu manifest
 *   manifest                  → pindai public/voice/*.mp3 lalu tulis manifest.json (dipakai HMI)
 *   gen <elevenlabs|azure|google> [--force] → buat semua klip yang belum ada lewat API, lalu manifest
 * Kunci API hanya dari env / .env (tidak pernah di kode, tidak dicetak utuh ke log).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { allPhrases, clipId, phraseKey } from "../src/audio/phrases";
import { speakable } from "../src/audio/speech";

const DIR = "public/voice";
mkdirSync(DIR, { recursive: true });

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

const allList = allPhrases(process.argv.includes("--core"));
const hasClip = (p: string) => ["m4a", "mp3", "wav"].some((x) => existsSync(`${DIR}/${clipId(p)}.${x}`));
/** --missing: hanya kalimat yang BELUM punya klip (untuk menambah rekaman tanpa mengulang semua). Skrip & split memakai daftar yang sama. */
const missingOnly = process.argv.includes("--missing");
const phrases = missingOnly ? allList.filter((p) => !hasClip(p)) : allList;

function writeList() {
  const rows = ["id,teks_layar,teks_diucapkan", ...phrases.map((p) => `${clipId(p)}.mp3,"${p.replace(/"/g, '""')}","${speakable(p).replace(/"/g, '""')}"`)];
  writeFileSync(`${DIR}/phrases.csv`, rows.join("\n"));
  console.log(`${phrases.length} frasa → ${DIR}/phrases.csv`);
}

function writeManifest() {
  const have = new Set(readdirSync(DIR));
  const m: Record<string, string> = {};
  for (const p of phrases) {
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

/** Skrip untuk ElevenLabs (web): satu kalimat per baris + jeda 1,5 dtk, urutan = urutan potongan. */
function writeScript() {
  const body = phrases.map((p) => speakable(p)).join(' <break time="1.5s" />\n');
  writeFileSync(`${DIR}/elevenlabs-script.txt`, body + "\n");
  writeList();
  console.log(`${phrases.length} kalimat → ${DIR}/elevenlabs-script.txt (${body.length} karakter)`);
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
  if (!files.length) { console.error("pakai: npm run voice -- split rekaman.mp3 [rekaman2.mp3 ...] [--core]"); process.exit(1); }
  const tmp = mkdtempSync(join(tmpdir(), "voice-"));
  try {
    let rate = 44100;
    const parts: Int16Array[] = [];
    for (const f of files) {
      const out = join(tmp, `in-${parts.length}.wav`);
      execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@44100", "-c", "1", resolve(f), out]);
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
    if (runs.length < need) { console.error(`hanya ${runs.length + 1} potongan suara terdeteksi, butuh ${phrases.length}. Pastikan semua kalimat skrip ikut tergenerate.`); process.exit(1); }
    const cuts = [...runs].sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, need).sort((x, y) => x.a - y.a);
    const weakest = Math.min(...cuts.map((c) => c.b - c.a)) * 10, nextGap = runs.length > need ? [...runs].sort((x, y) => (y.b - y.a) - (x.b - x.a))[need] : null;
    const bounds = [first, ...cuts.flatMap((c) => [c.a, c.b]), last + 1];
    const pad = Math.round(0.12 / 0.01), tail = Math.round(0.2 / 0.01);
    console.log("no  durasi  kalimat");
    for (let k = 0; k < phrases.length; k++) {
      const s0 = Math.max(0, bounds[k * 2] - pad) * win, s1 = Math.min(rms.length, bounds[k * 2 + 1] + tail) * win;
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
    console.log(`\njeda pemisah terpendek ${weakest} ms${nextGap ? `; jeda non-pemisah terpanjang ${(nextGap.b - nextGap.a) * 10} ms` : ""}.`);
    if (nextGap && (nextGap.b - nextGap.a) * 10 > weakest * 0.7) console.warn("PERINGATAN: jeda pemisah dan jeda dalam kalimat mirip panjangnya, cek urutan klip (dengarkan beberapa).");
    writeManifest();
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

loadEnv();
const [cmd, arg] = process.argv.slice(2);
if (cmd === "list") writeList();
else if (cmd === "script") writeScript();
else if (cmd === "split") split(process.argv.slice(3).filter((a) => !a.startsWith("--")));
else if (cmd === "manifest") writeManifest();
else if (cmd === "gen") await gen(arg ?? "", process.argv.includes("--force"));
else console.log("pakai: npm run voice -- script [--core] | split <file.mp3...> [--core] | list [--core] | manifest | gen <elevenlabs|azure|google> [--core] [--force]");
