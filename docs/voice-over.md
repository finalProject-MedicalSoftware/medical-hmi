# Voice-over robot (klip suara)

HMI memecah setiap ucapan menjadi kalimat. Kalimat yang punya klip rekaman diputar dari `public/voice/<id>.mp3`.
Kalimat tanpa klip, misalnya nama obat baru dari SIMRS, tetap diucapkan oleh TTS perangkat. Jadi data SIMRS apa pun tetap terucap.
Klip hanya membuat suaranya lebih natural, dan tetap jalan offline.

Default kecepatan sekarang 0,82×. Langkah presentasi baru berganti setelah robot selesai bicara, ditambah jeda napas.

## Pilihan A — ElevenLabs web, satu file, dipotong otomatis (disarankan)

Akun gratis ElevenLabs menolak suara *library* lewat API (galat `402 paid_plan_required`).
Karena itu cara paling mudah: generate seluruh skrip sekali di web, lalu potong otomatis di Mac.

1. Buat skrip: `npm run voice -- script --core`. Hasilnya `public/voice/elevenlabs-script.txt` (48 kalimat, sekitar 2.200 karakter, kurang lebih 2.200 kredit).
2. Di elevenlabs.io → **Text to Speech**:
   - Model: **Eleven Multilingual v2**. Model v3 tidak mendukung tag `<break>`.
   - Voice: satu suara hangat dan tenang. Settings: Speed sekitar **0,9**, Stability sekitar **55%**.
   - Tempel **seluruh isi** `elevenlabs-script.txt` apa adanya, termasuk tag `<break time="1.5s" />`. Tag itu jeda 1,5 detik yang dipakai sebagai titik potong.
   - Generate, lalu Download mp3.
3. Potong: `npm run voice -- split ~/Downloads/<nama-file>.mp3 --core`.
   Perintah ini membuat 48 klip `.m4a` di `public/voice/` dan `manifest.json`, lalu mencetak tabel durasi tiap kalimat untuk dicek.
4. Kalau ElevenLabs memotong skrip panjang (hasilnya kurang dari 48 kalimat), generate per bagian, misalnya 16 baris tiap kali.
   Urutannya harus tetap sama. Lalu jalankan `npm run voice -- split bagian1.mp3 bagian2.mp3 bagian3.mp3 --core`.
5. Kalau ada kalimat yang salah ucap, ulangi hanya kalimat itu di web. Simpan sebagai `<id>.mp3` sesuai `phrases.csv` di `public/voice/`, hapus `.m4a`-nya, lalu jalankan `npm run voice -- manifest --core`.

Jangan ubah teks kalimat di kode setelah merekam. Kalau teks berubah, `id` ikut berubah dan klip lama tidak terpakai.

Lewat API dengan akun gratis tetap bisa, asal memakai suara *default/premade* ElevenLabs, bukan suara library.
Isi `ELEVENLABS_VOICE_ID` dengan ID suara premade.

## Pilihan B — Otomatis lewat API (ElevenLabs / Azure / Google)

1. Salin `.env.example` menjadi `.env`, lalu isi kunci provider yang dipakai. `.env` tidak di-commit.
2. Jalankan salah satu:
   - `npm run voice -- gen elevenlabs --core`: butuh `ELEVENLABS_API_KEY` dan `ELEVENLABS_VOICE_ID` (ID ada di halaman Voices, menu "Copy voice ID").
   - `npm run voice -- gen azure`: butuh `AZURE_SPEECH_KEY` dan `AZURE_SPEECH_REGION`.
   - `npm run voice -- gen google`: butuh `GOOGLE_TTS_API_KEY`.
3. Skrip hanya membuat file yang belum ada. Tambahkan `--force` untuk membuat ulang semuanya, lalu manifest ditulis otomatis.

### Azure AI Speech (Microsoft)
1. Buka portal.azure.com → **Create a resource** → **Speech service**. Pilih region **Southeast Asia** dan tier **Free F0**.
2. Buka resource tersebut → **Keys and Endpoint**. Salin **KEY 1** ke `AZURE_SPEECH_KEY` dan region ke `AZURE_SPEECH_REGION` (contoh `southeastasia`).
3. Pilih suara: `id-ID-GadisNeural` (perempuan) atau `id-ID-ArdiNeural` (laki-laki).
   Kecepatan diatur lewat `AZURE_RATE` (`-10%` berarti lebih pelan). Suara bisa dicoba dulu di Speech Studio → Voice Gallery.

### Google Cloud Text-to-Speech
1. Buka console.cloud.google.com, buat project, lalu aktifkan **Cloud Text-to-Speech API**. Fitur ini butuh billing aktif, meskipun ada kuota gratis bulanan.
2. Buka **APIs & Services → Credentials → Create credentials → API key**, lalu batasi key itu hanya untuk Text-to-Speech API.
3. Isi `GOOGLE_TTS_API_KEY`. Atur suara dengan `GOOGLE_VOICE`, misalnya `id-ID-Wavenet-A` (A dan D perempuan, B dan C laki-laki).
   Nama suara terbaru bisa dilihat di halaman "Supported voices".

## Mana yang dipilih?
- **ElevenLabs**: suara paling hangat dan ekspresif. Cocok karena Anda sudah punya akun.
- **Azure Neural**: natural, kuota gratis besar, dan proses pembuatannya stabil. Ini pilihan aman kalau ingin otomatis.
- **Google WaveNet / Chirp**: kualitasnya mirip Azure, tapi butuh billing.

Pendapat saya: rekam 46 kalimat inti dengan ElevenLabs secara manual dulu.
Kalau nanti butuh semua variasi, pakai `gen` dengan provider dan suara yang sama agar suaranya konsisten.
