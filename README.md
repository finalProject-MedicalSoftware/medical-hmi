<div align="center">

<img src="docs/readme/nevo-head.png" width="120" alt="Kepala robot NEVO" />

# NEVO HMI

**Wajah dan layar pasien di kepala robot pengantar obat NEVO.**
Robot tiba di kamar, menyapa pasien, menjelaskan cara pakai tiap obat dengan animasi dan suara,
lalu menunggu pasien mengambil obatnya sendiri, tanpa sentuhan dan tanpa perawat ikut masuk ke ruang isolasi.

<img src="docs/readme/hero-care.gif" width="640" alt="Wajah Care berkedip dan melirik" />

React · TypeScript · Vite · Remotion · three.js · MediaPipe · Capacitor (APK Android)

</div>

---

## Isi

- [Wajah robot](#wajah-robot)
- [Alur di kamar pasien](#alur-di-kamar-pasien)
- [Penjelasan cara pakai obat](#penjelasan-cara-pakai-obat)
- [Suara](#suara)
- [Pengaturan](#pengaturan)
- [Menjalankan](#menjalankan)
- [Sambungan ke robot](#sambungan-ke-robot)
- [Struktur kode](#struktur-kode)
- [Prinsip](#prinsip)

## Wajah robot

Ada lima mode wajah, dipilih di **Pengaturan → Suara & layar → Wajah robot**. Pilihan tersimpan di tablet.

<img src="docs/readme/modes.png" alt="Lima mode wajah: Care, Klasik NEVO, Matriks LED, Garis EKG, Geometri" />

| Mode | Gaya | Dari mana idenya |
|---|---|---|
| **Care** (default) | mata pil berpupil, alis, mulut, iris berubah warna sesuai perasaan | karakter ramah untuk pasien |
| **Klasik NEVO** | mata pil berpendar dan alis melengkung | bahasa visual NEVO pertama |
| **Matriks LED** | 30×20 titik LED, ekspresi dari titik yang menyala | papan nomor antrean di rumah sakit |
| **Garis EKG** | satu garis detak jantung; mata = kompleks QRS, mulut = jejak pulsa | monitor pasien |
| **Geometri** | lingkaran, setengah lingkaran, persegi, dua warna NEVO | poster datar tanpa efek cahaya |

Semua mode memakai 17 ekspresi yang sama (ramah, senang, sedih, bingung, terkejut, tidur, berputar, menelepon, dan lainnya):

<img src="docs/readme/expressions.gif" alt="Ekspresi berganti di kelima mode" />

<table>
<tr>
<td align="center"><img src="docs/readme/idle-ecg.gif" width="380" alt="Mode Garis EKG hidup" /><br /><sub>Garis EKG: batang penyapu monitor dan kedip</sub></td>
<td align="center"><img src="docs/readme/idle-led.gif" width="380" alt="Mode Matriks LED hidup" /><br /><sub>Matriks LED: titik menyala dan mati seperti LED sungguhan</sub></td>
</tr>
</table>

**Wajah selalu hidup.** Mata berkedip dengan jeda acak dan mengikuti orang di depan kamera (MediaPipe). Saat robot berbicara, mulut ikut bergerak.

**Bisa disentuh:**

| Sentuhan | Reaksi | Bunyi |
|---|---|---|
| ketuk sekali | senang, percikan | pop |
| ketuk 3 kali cepat | jatuh hati, hati beterbangan | denting |
| ketuk 6 kali | pusing | boing |
| elus (geser sambil menekan) | meleleh senang | denting |
| ketuk saat tidur | kaget, lalu tidur lagi | terbangun |

## Alur di kamar pasien

Kamar isolasi digambar dalam 3D (three.js). Siang dan malam mengikuti jam tablet.

<img src="docs/readme/world-3d.png" alt="Adegan 3D: robot tiba, berputar, pasien mengambil obat, terima kasih" />

1. **Tiba**: robot menyapa dan meminta pasien menunjukkan **gelang QR** ke kamera. Data obat baru tampil setelah gelang cocok.
2. **Menjelaskan**: tiap obat dijelaskan cara pakai, berapa kali sehari, sebelum/sesudah makan, dan berapa lama. Pasien bisa melambaikan tangan untuk **memanggil perawat** (pemberitahuan di web). Gelang yang tiga kali tidak cocok juga memanggil perawat.
3. **Berputar 180°**: laci obat di punggung robot menghadap pasien.
4. **Menunggu diambil**: pengingat lembut di 60 detik, perawat dipanggil lewat web di 120 detik.
5. **Terima kasih** atau **tidak diambil** (perawat diberi tahu). Serah-terima selalu oleh manusia; tidak ada perpindahan otomatis dari "tiba" ke "diserahkan".

**Tablet menyala ulang** saat robot masih di samping pasien: gateway mengirim `HMI_RESUME`, layar kembali ke langkah semula. Kalau posisinya tidak pasti, layar menunggu perawat dan robot tidak dilepas.

**Laporan interaksi** (durasi, hasil gelang, pengulangan, cek pemahaman, hasil akhir; tanpa nama dan MRN) disimpan di tablet sampai server menerimanya, lalu tampil di web pada Log Aktivitas > Interaksi Pasien.

**Henti darurat** (`EMERGENCY_STOP`) menutup seluruh layar tanpa animasi sampai perawat melepasnya.

## Penjelasan cara pakai obat

Animasi mengikuti data obat dari SIMRS. Bentuk dan warna obat diambil dari nama obatnya (kapsul Amoxicillin merah-putih, tablet CTM kuning, vial, ampul, infus), lalu jumlah dan caranya diperagakan: diminum, dikunyah, dilarutkan, diteteskan, dioles, dihirup, atau disuntik oleh perawat.

<img src="docs/readme/recipe-oral.gif" width="560" alt="Peragaan minum 1 tablet dengan air" />

Kartu dibuat dengan Remotion, jadi setiap frame bisa diperiksa satu per satu (lihat [rute QA](#rute-qa)).

## Suara

- **Ucapan**: klip rekaman ElevenLabs di `public/voice/` (daftar di `manifest.json`). Tidak ada TTS di tablet; kalimat yang belum direkam hanya tampil sebagai teks.
- **Efek suara**: 33 bunyi di `public/sfx/`, dirender dengan [earshot](https://github.com/Leonxlnx/earshot) (MIT) dan dibuat ulang dengan `scripts/sfx.sh`. Ada bunyi untuk tiap status robot, perintah, sentuhan wajah, dan gerakan dalam adegan (ambil obat, menelan, mengunyah, tablet larut, tetes, semprot, oles). Kalau berkas gagal dimuat, dipakai nada WebAudio cadangan, jadi robot tidak pernah bisu.

Semua bunyi bisa dicoba satu per satu di **Pengaturan → Suara & layar**.

## Pengaturan

Pengaturan dibuka lewat **Mode Perawat**: tekan tahan pojok layar 2 detik atau ketuk 5 kali, lalu masukkan PIN.

<img src="docs/readme/settings-sound.png" alt="Pengaturan: layar, wajah robot, suara" />

<table>
<tr>
<td><img src="docs/readme/settings-connection.png" alt="Pengaturan koneksi dan pairing" /></td>
<td><img src="docs/readme/settings-diagnostics.png" alt="Pengaturan diagnostik" /></td>
</tr>
<tr>
<td align="center"><sub>Koneksi: pairing tablet dengan kode 6 digit</sub></td>
<td align="center"><sub>Diagnostik</sub></td>
</tr>
</table>

| Kelompok | Menu |
|---|---|
| Sambungan | Koneksi (gateway / WS lokal, pairing kode 6 digit), USB |
| Pengalaman | Suara & layar (kecerahan, suasana kamar 3D, kedip, mode wajah, volume, uji bunyi), Kamera & gerak, Panggilan dokter |
| Sistem | Keamanan (PIN perawat), Diagnostik, Pengembang |

## Menjalankan

```sh
npm install
npm run dev          # http://localhost:5175
npm test             # vitest
npm run typecheck
npm run build        # tsc + vite build → dist/
npm run fake-robot   # robot tiruan untuk uji tanpa robot fisik
npm run android:apk  # build + cap sync + gradlew assembleDebug
```

APK debug ada di `android/app/build/outputs/apk/debug/app-debug.apk` (pasang dengan `adb install -r app-debug.apk`). Uji dengan Postman dan langkah APK lengkap ada di [`docs/UJI-POSTMAN-DAN-APK.md`](docs/UJI-POSTMAN-DAN-APK.md).

### Kunci aplikasi (kiosk)

Opsional. Setelah disiapkan, tombol Home dan aplikasi lain tidak bisa dibuka. Tanpa langkah ini aplikasi berjalan seperti biasa.

1. Pakai tablet tanpa akun Google (biasanya perlu reset pabrik; Android menolak pemilik perangkat bila sudah ada akun).
2. Pasang APK, buka sekali, beri izin kamera dan mikrofon, sambungkan Wi-Fi, lalu pasangkan tablet. Setelah terkunci, pengaturan Android tidak bisa dibuka.
3. `adb shell dpm set-device-owner id.medicaldelivery.nevohmi/.KioskAdmin`
4. Buka ulang aplikasi. Membuka kunci sementara: **Pengaturan → Keamanan → Kunci aplikasi**.

Pemilik perangkat umumnya hanya bisa dilepas dengan reset pabrik, jadi coba dulu di tablet cadangan.

PIN bawaan wajib diganti saat pertama membuka Pengaturan.

**Docker (statis):** `docker build -t nevo-hmi . && docker run -p 3200:80 nevo-hmi`

### Rute QA

| URL | Isi |
|---|---|
| `/` | aplikasi tablet (kiosk): layar penuh wajah dan presentasi |
| `?layout=sidebar&settings=sound` | Pengaturan ditambatkan di samping, langsung ke menu tertentu |
| `?expr=happy` · `?state=WAITING_PICKUP` | paksa ekspresi atau state robot |
| `?link=local&ws=ws://IP:8765&robot=TFRB5&ui=TFUI5` | sambungan QA (tidak disimpan) |
| `?view=scene&s=arrive` (juga `rotate`, `pickup`, `thanks`, `notCollected`, `call`) | adegan 3D (`&ui=0` menyembunyikan tombol) |
| `?view=scene&s=recipe&r=ORAL&f=250&u=tablet` | kartu cara pakai, berhenti di frame `f` |
| `?view=scene&s=what` (juga `times`, `meal`, `calendar`, `special`) | kartu animasi lain |

## Sambungan ke robot

| Mode | Jalur | Catatan |
|---|---|---|
| Simulasi | tanpa jaringan | demo lengkap di tablet |
| WS lokal robot | `ws://<robot>:8765` | frame `{code,data}` apa adanya; jalur utama di robot |
| Gateway | `ws://<host>:8083/ws/v1/deliveries` | sesi `SI UI {ui_id, token}`; token perangkat dari pairing kode 6 digit |
| USB | plugin native `UsbWs` | tablet tersambung kabel ke robot |

Token dikirim di dalam pesan `SI`, tidak lewat URL, dan di log hanya ditampilkan 4 karakter pertamanya. Frame milik robot lain (`robot_id` berbeda) diabaikan.

**Uplink yang dimengerti:** `READY`/`INIT`, `POSITION` (baterai), `BRIEF` (daftar obat dari SIMRS), `HMI_RESUME`, `GOAL_COMPLETE{sequence}`, `PHASE{phase}` (`ARRIVED|PRESENTING|ROTATING|WAITING_PICKUP|COLLECTED|NOT_COLLECTED|IDLE`), `ROBOT_STUCK`, `EMERGENCY_STOP`, `ERROR`.
**Downlink dari HMI:** `PRESENT_DONE{sequence}`, `PICKUP_CONFIRM`, `CALL_STATE`, `HMI_REPORT`, `HMI_ATTENTION`.
Contoh `BRIEF` lengkap ada di `src/sim/demo.ts` (`SAMPLE_BRIEF`). Kontrak lengkapnya di repo induk: `docs/api-contracts/hmi.md`.

## Struktur kode

| Folder | Isi |
|---|---|
| `src/face/` | mode wajah (`CareFace`, `EyesFace`, `LedFace`, `EcgFace`, `GeoFace`), `expressions.ts` (17 ekspresi), `glyph.ts` (ekspresi ringkas untuk LED/EKG/Geometri), `Face.tsx` (pemilih mode + reaksi sentuh), `useIdleLife.ts` |
| `src/states/` | `machine.ts`: frame robot → state, privasi `shouldShowPatientData` |
| `src/meds/` | `BRIEF` → langkah penjelasan → garis waktu presentasi |
| `src/cards/` | kartu Remotion: `RecipeStory` (peragaan cara pakai + `sceneCues`), `MotionCard` |
| `src/world3d/` | kamar isolasi 3D, robot, karakter pasien dan perawat |
| `src/audio/` | klip suara (`useVoice`, `phrases`), efek suara (`sfx.ts`) |
| `src/link/` · `src/useHmi.ts` | WS lokal, gateway, USB, reconnect; satu pintu frame |
| `src/vision/` | kamera MediaPipe: kehadiran, arah pandang, lambaian |
| `src/call/` | video call dokter (WebRTC, signaling lewat gateway) |
| `src/settings/` · `src/nurse/` | Pengaturan bersubmenu dan Mode Perawat (PIN) |
| `brand/` | logo sumber + `render.py` (ikon Android, splash, favicon, kepala tanpa latar) |
| `scripts/` | `voice.ts` (klip suara), `sfx.sh` (efek suara), `fake-robot.mjs`, `prepare-vision.mjs` |

## Prinsip

- **Privasi**: layar di koridor hanya menampilkan wajah. Data obat muncul setelah robot tiba **dan** gelang pasien cocok. Tablet tidak merekam dan tidak mengenali identitas wajah.
- **Data sintetis**: data demo bertanda `[MOCK]`/`SIMULATED` lewat kode.
- **Tanpa hardcode**: alamat, port, dan token diatur lewat Pengaturan/env. Secret tidak pernah di-commit.
- **Ramah gerak**: `prefers-reduced-motion` dihormati; animasi berhenti di frame akhir dan adegan tidak berbunyi.
- Frame yang tidak dikenal diabaikan dengan aman.
