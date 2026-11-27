# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(React + Vite, dibungkus Capacitor Android untuk tablet robot; bahasa desainnya sendiri, bukan Material.)

## Users

- **Pasien rawat inap (utama, layar wajah/presentasi):** sering lansia atau sedang sakit, membaca dari jarak 0,5–1,5 m. Mereka menerima obat sendiri dari robot (steril) dan perlu memahami aturan pakai.
- **Perawat (Mode Perawat + Pengaturan):** berdiri di samping robot dengan waktu singkat. Mereka memverifikasi identitas, mengulang penjelasan, menyerahkan manual, dan mengatur sambungan tablet.
- **Teknisi/pengembang (Pengaturan → Diagnostik/Pengembang):** memasang tablet ke robot TFRB5, memasangkan (pairing) tablet ke gateway, dan menguji alur. *(inferensi dari repo; dikonfirmasi lewat brief user 26/11)*

## Product Purpose

HMI tablet di robot pengantar obat NEVO: menampilkan wajah robot, menjelaskan aturan pakai obat dari SIMRS (animasi + suara satu suara ElevenLabs), memverifikasi gelang pasien, memanggil dokter lewat video, lalu meminta pasien mengambil obat. Berhasil bila pasien paham dan mengambil obat yang benar tanpa sentuhan petugas.

## Positioning

Robot medis yang **menjelaskan** obat, bukan sekadar mengantar: aturan pakai terstruktur dari resep SIMRS dibacakan dan dianimasikan per langkah, dengan identitas gelang dan kanal dokter di tempat.

## Operating Context

- Tablet landscape terpasang di robot, mode kiosk, layar terus menyala, di bangsal (siang terang, malam redup).
- Sambungan: Wi-Fi ke gateway `medical-ws` (utama, SI UI + token perangkat hasil pairing kode 6 digit), WS lokal robot (`nevo_ws_bridge`), atau USB (ADB forward). Robot uji: TFRB5 / UI TFUI5.
- Aplikasi acuan perusahaan: `reference-app/nevo-app` (v2.0, penerus tifa-app v1.4). Pengaturan HMI mengikuti struktur dan dunia visualnya. *(dipatok user 26/11)*

## Capabilities and Constraints

- Protokol `{code,data}` gaya TIFA. Kontrak: `docs/api-contracts/hmi.md`, `robot-ws-tifa.md`.
- Tanpa hardcode URL/port/token/ID: semuanya dari env, lalu ditimpa dari Pengaturan. Token hanya di penyimpanan native dan di log hanya 4 karakter awal.
- Henti darurat (`EMERGENCY_STOP`) mengambil alih layar dari state apa pun.
- Tidak ada emoji di UI: ikon dari `src/ui/Icon.tsx`. Data pasien hanya sintetis.
- Offline-first: font dan aset dibundel lokal.

## Brand Commitments

- Nama robot **NEVO**. Dunia visual pengaturan mengikuti nevo-app (teal `#0EA5A6`, latar terang sejuk, Plus Jakarta Sans), tapi kode ditulis sendiri, tidak disalin. *(dipatok user)*
- Layar pasien memakai Atkinson Hyperlegible untuk keterbacaan.
- Bahasa Indonesia, singkat, ramah lansia.

## Evidence on Hand

- Data obat: katalog seed SIMRS Dummy (`src/sim/catalog.ts`).
- Klip suara: 115 kalimat ElevenLabs (`public/voice/`).
- Tidak ada testimoni, angka klinis, atau klaim hasil. Jangan dibuat-buat.

## Product Principles

1. Keselamatan pasien di atas kecantikan: status robot, identitas, dan henti darurat selalu jelas.
2. Perawat menyelesaikan tugas dalam hitungan detik: kontrol besar dan bahasa tindakan.
3. Sambungan memulihkan diri sendiri. Bila tidak bisa, beri tahu apa yang harus dilakukan.
4. Satu suara, satu dunia: tidak ada unsur yang berganti gaya di tengah alur.

## Accessibility & Inclusion

- Target sentuh ≥ 48 px (pasien lansia ≥ 72 px). Kontras ≥ 4.5:1.
- Gerak dikurangi bila `prefers-reduced-motion`.
