# NEVO HMI

Antarmuka tablet di kepala robot pengantar obat NEVO: **wajah ekspresif**, panduan aturan pakai, serah-terima steril (tanpa sentuh), video call dokter. Desain: [`medical-delivery-system/docs/hmi/DESAIN-HMI.md`](https://github.com/finalProject-MedicalSoftware/medical-delivery-system) (disetujui 2026-11-18).

## Status
| Tahap | Isi | Status |
|---|---|---|
| **M1** | wajah NEVO (mata pil berpendar, alis melengkung, kedip ±2 dtk, mata mengikuti pointer) + mode `emoji`, 17 ekspresi, mesin status, simulator | **selesai (direvisi)** |
| **M2** | alur tiba → sapaan → penjelasan tiap obat (animasi) → putar → tunggu → terima kasih/tidak diambil; privasi layar | **selesai** |
| **M3** | sambungan robot: WS lokal (8765) dan gateway (`SI UI`), robot simulasi reaktif | **selesai** (belum diuji dengan robot/Postman) |
| M4 | kamera tablet: kehadiran, mata mengikuti orang, isyarat tangan | berikutnya (butuh keputusan pustaka deteksi) |
| M5 | video call dokter (WebRTC; signaling lewat gateway) | menunggu HTTPS + signaling dari rekan |
| M6 | mode wajah `friendly` dan `realistic` | |
| M7 | Capacitor + Gradle APK, mode kiosk | menunggu versi Android tablet |

## Menjalankan
```sh
npm install
npm run dev          # http://localhost:5175  (simulator: panel kontrol + layar)
npm test             # 38 tes
npm run build        # tsc + vite build
```
- **Simulator** `/`: pilih mode wajah, **Jalankan demo** (robot berangkat → tiba → HMI menjelaskan obat → robot simulasi berputar/menunggu/obat diambil), paksa state, semua ekspresi, log frame dua arah. Gerakkan pointer di layar: mata mengikuti.
- **Kiosk** (layar pasien): `?view=face&mode=eyes|emoji`; tersambung WS lokal robot: `&link=local&ws=ws://IP:8765&robot=TFRB5&ui=TFUI5`; QA visual satu layar: `&state=PRESENTING` (memakai BRIEF contoh) atau `&expr=happy`.
- **Docker** (statis): `docker build -t nevo-hmi . && docker run -p 3200:80 nevo-hmi`.

## Sambungan robot (M3)
| Mode | Jalur | Catatan |
|---|---|---|
| Simulasi | tanpa jaringan | demo di simulator |
| WS lokal robot | `ws://<robot>:8765` | frame `{code,data}` apa adanya; tanpa handshake; jalur utama di robot |
| Gateway | `ws://<host>:8083/ws/v1/deliveries` | HMI = sesi `SI UI {ui_id, token}`; menerima uplink robot, mengirim `PRESENT_DONE`/`CALL_STATE` |

Token gateway dikirim di dalam pesan SI (bukan URL) dan **tidak disimpan**. Frame milik robot lain (`robot_id` berbeda) diabaikan; `ERROR` gateway (`data.error`) menjadi galat sambungan, bukan state robot.

## Frame (uji dengan Postman sebagai robot, mode Gateway)
Robot (Postman WebSocket ke gateway) mengirim `SI ROBOT` lalu frame uplink; HMI (mode Gateway) menerimanya:
```
{"code":"SI","data":{"type":"ROBOT","robot_id":"TFRB5"}}
{"code":"ACK","data":{"robot_id":"TFRB5","command_id":"OP","status":"ENQUEUED"}}
{"code":"POSITION","data":{"robot_id":"TFRB5","x":1.2,"y":0.4,"battery":82}}
{"code":"BRIEF","data":{"robot_id":"TFRB5","sequence":1,"items":[ ...items[] SIMRS dengan dose... ]}}
{"code":"GOAL_COMPLETE","data":{"robot_id":"TFRB5","sequence":1}}
{"code":"PHASE","data":{"robot_id":"TFRB5","sequence":1,"phase":"ROTATING|WAITING_PICKUP|COLLECTED|NOT_COLLECTED|IDLE"}}
```
HMI membalas `PRESENT_DONE {robot_id, ui_id, sequence}` saat selesai menjelaskan obat (gateway meneruskan ke robot; `PRESENT_DONE`/`CALL_STATE` diizinkan tanpa `ALLOW_ROBOT_MOTION`). Contoh `BRIEF` lengkap: `src/sim/demo.ts` (`SAMPLE_BRIEF`).

## Struktur
- `src/face/` — `expressions.ts` (model ekspresi mata), `EyesFace.tsx`, `emojiModel.ts` + `EmojiFace.tsx`, `Face.tsx` (pemilih mode), `useIdleLife.ts` (kedip ±2 dtk, pandangan).
- `src/states/machine.ts` — `reduce(state, frame, now)`: frame robot → state; `BRIEF` disimpan dan dibuang saat robot berangkat; tidur 15 mnt; baterai < 20 %; **privasi** `shouldShowPatientData`.
- `src/meds/` — `types.ts` (`Brief`, `parseBrief`), `steps.ts` (obat → langkah animasi), `timeline.ts` (sapaan → obat → selesai).
- `src/scenes/` — adegan SVG: perawat→pasien, obat+cara pakai (minum/kunyah/larut/tetes/oles/hirup/suntik), jadwal harian, makan, kalender, obat khusus, putar robot, ambil obat, terima kasih, tidak diambil, telepon.
- `src/Stage.tsx` — menyusun wajah + adegan sesuai state; hitung mundur pengambilan (pengingat 60 dtk, batas 120 dtk tampilan).
- `src/link/robotLink.ts` — WS lokal/gateway, klasifikasi frame, reconnect. `src/useHmi.ts` — satu pintu frame (jaringan + simulator).
- `src/sim/` — skrip demo, `SAMPLE_BRIEF`, simulator.

## Prinsip
Layar koridor = wajah saja; data obat baru muncul saat robot `ARRIVED`/`PRESENTING`/`WAITING_PICKUP`. Tidak merekam, tidak mengenali identitas. Hormati `prefers-reduced-motion`. Frame tak dikenal diabaikan.

## Frame yang dimengerti (M1)
`ACK{command_id:"OP",status:"ENQUEUED"}`, `POSITION`, `GOAL_COMPLETE{sequence}`, `PHASE{phase}` (`IDLE|ARRIVED|PRESENTING|IN_CALL|ROTATING|WAITING_PICKUP|COLLECTED|NOT_COLLECTED`), `ROBOT_STUCK`, `ERROR`, `READY`, baterai di `data.battery`. `PHASE` dan `BRIEF` adalah permintaan baru untuk dev robotik (lihat `docs/untuk-dev-robotik/GERAK-PUTAR-DAN-SERAH-TERIMA.md`).

## Revisi 2026-11-19 (M1–M5 sisi HMI)

- **Bug sisa ekspresi** (air mata/tanda marah menempel) diperbaiki: aksen tidak lagi memakai `AnimatePresence`.
- **Mode berputar**: tanda sinyal chevron merah di sisi layar + mata menoleh kiri-kanan (bukan busur di bawah mata).
- **Adegan 3D isometrik** (`src/scenes/iso/`, kit skill `anatomy`): `RotateScene` = kamera mengorbit 180° (tray di belakang robot berputar ke pasien); `PickupScene` = tangan masuk dari belakang, meraih dan menarik obat.
- **Layar penuh**: default = wajah saja. **Klik dua kali** (ketuk dua kali) layar membuka pengaturan; `?layout=sidebar` memakai tata letak simulator lama. Mode wajah dan sambungan lokal tersimpan, sambung otomatis.
- **Panggilan video** (`src/call/`): sinyal `CALL_REQUEST/ACCEPT/DECLINE/SIGNAL/END` lewat gateway; dokter = pengirim offer, HMI menjawab; pasien bisa memulai ("Panggil dokter", dokter menerima di web, offer dibuat setelah `CALL_ACCEPT`). Uji tanpa dokter nyata: tombol "Dokter tiruan menelepon" (loopback). Butuh HTTPS atau localhost. `iceServers` dari pengaturan (JSON), tanpa hardcode.
- Belum: M4 kamera (MediaPipe), M6 mode friendly/realistic, M7 APK.

## Revisi 2 (2026-11-19)
- **Wajah "Lensa"** (default, desain sendiri, `src/face/LensFace.tsx` + `lensModel.ts`): mata lensa squircle, pupil gelap + kilau terpisah (tidak menyatu dengan mata), ekspresi dari kelopak (bukan alis), iris berubah warna (cyan/merah/biru/pink), mulut mungil. Mode "Klasik" (mata pil) tetap ada dengan warna mata digelapkan.
- **Menu klik dua kali** layar penuh: rail Status / Sambungan / Wajah / Panggilan / Simulasi.
- Baterai rendah kini berlaku juga dari state ERROR/SLEEPING; tombol "Baterai rendah"/"Galat" di simulator mereset ke IDLE dulu.

## Revisi 3-4 (2026-11-19)
- **Mode wajah**: `Care` (default; mata pil + pupil + alis + mulut + iris berwarna) dan `Klasik NEVO`. Robot 3D, Lensa, Emoji dihapus. Kilau putih Klasik kini ikut memipih saat kedip. **Kedip acak**: kiri/kanan bisa sendiri-sendiri, rata-rata tiap N detik (Pengaturan > Wajah).
- **Animasi alur = motion graphic kamar isolasi RS** (`src/scenes/world/`, `flow.tsx`): pasien bermasker di tempat tidur, robot NEVO (tampak samping) tiba, berputar 180°, pasien berdiri mengambil obat dari tray belakang, terima kasih, tidak diambil (perawat datang), telepon dokter. Adegan anatomy 3D dihapus.
- **Animasi obat mengikuti data SIMRS**: bentuk obat dari nama/satuan (kapsul Amoxicillin merah-putih, Omeprazole ungu-pink, tablet CTM kuning, vial, ampul, kantong infus), jumlah, kali/hari, makan, lama; pasien nyata mempraktikkan cara pakai. Katalog = seed SIMRS (`src/sim/catalog.ts`); pilih obat di Pengaturan > Obat.
- **Pengaturan**: ketuk dua kali layar → PIN (bawaan 1234, 5 salah = kunci 30 dtk) → menu tema terang gaya NEVO app: Dasar (kecerahan, volume), Sambungan, Wajah, Kamera, Panggilan, Obat, Simulasi, Keamanan (ganti PIN), Tentang.
- **M4 kamera** (`src/vision/`, MediaPipe, opt-in) dan panggilan video (`src/call/`) tetap.

## Revisi 5 (2026-11-20)
- Kedip hanya dua mata (kedip satu mata dihapus). Alis dan mulut di KEDUA mode kini selalu ada dan bergerak ala servo (spring kaku, kedutan alis acak, mulut bergerak bertahap saat robot bicara). Care: ekspresi senang tidak lagi ^^ (mata terbuka, pipi terangkat, pupil membesar).
- Animasi: token gerak (`src/motion.ts`), peralihan adegan ala potongan video, kamera pelan, robot masuk dengan perlambatan + roda mengikuti jarak, **putaran robot sungguhan** (samping → depan → samping, `yaw`), orang bernapas.
- Kamera M4: pelacakan mata lebih terlihat (gain besar, dihaluskan, ±12 fps, kamera menang atas pointer saat ada orang), pratinjau uji + titik hidung + saklar "balik arah".
- Suara: ucapan Indonesia perangkat (`src/audio/`), teks dari data SIMRS (nama obat dinormalkan: 500mg → 500 miligram), durasi langkah menyesuaikan panjang ucapan, mulut robot bergerak saat bicara. Kecepatan/volume di Pengaturan > Dasar.
- Kontrak SIMRS ↔ HMI: `src/meds/contract.test.ts` memastikan langkah animasi, caption, dan ucapan = kalimat `instructions` SIMRS untuk semua kombinasi dosis (resep lama tanpa `dose`: teks apa adanya; catatan dokter dibacakan).
- PIN dimatikan secara bawaan (nyalakan di Pengaturan > Keamanan).
- M7: Capacitor Android (`android/`), `npm run android:apk`, robot tiruan `npm run fake-robot`, panduan `docs/UJI-POSTMAN-DAN-APK.md`.
