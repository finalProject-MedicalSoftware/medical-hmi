---
version: 1
slug: "src-settings"
primary_target: "src/settings"
related_targets: []
---

# Surface: Pengaturan tablet (Mode Perawat → Pengaturan)

Mode: Operate. Audiens: perawat dan teknisi di samping robot, berdiri, waktu singkat, tablet landscape 1280×800.
Tugas: memasangkan tablet ke gateway, memilih jalur (Wi-Fi gateway / WS lokal / USB), memantau dan memulihkan sambungan, mengatur suara, layar, kamera, panggilan, PIN, membaca diagnostik, dan menjalankan alat pengembang.
Batasan: struktur dan dunia visual dipatok user = pengaturan nevo-app/tifa-app (rail submenu horizontal, header brand + judul + chip grup, kartu putih di latar sejuk, teal #0EA5A6, Plus Jakarta Sans), dikembangkan untuk HMI medis. Kode ditulis sendiri.

## Direction contract

THESIS: Pengaturan nevo yang sama dikenalnya oleh perawat, tetapi sambungan robot tampil sebagai benda nyata, bukan baris status. Menolak susunan kartu ikon-judul-teks yang seragam dan banner galat yang bertumpuk.

OWN-WORLD: Latar sejuk #F3F6F7 dengan tint teal, kartu putih radius 24, kontrol radius 14, teal #0EA5A6/#087F83/#E0F7F7 untuk pilihan dan tindakan utama, merah #D7263D hanya untuk bahaya, amber untuk peringatan. Plus Jakarta Sans 400–800, angka tabular. Ikon garis 2px satu gaya. Bayangan lembut ber-offset bernuansa teal.

STORY: Perawat membuka Pengaturan dan langsung melihat apakah tablet tersambung ke robot. Bila belum: satu jalan jelas (ketik kode 6 digit / pindai QR). Bila bermasalah: penyebab dan tombol pemulihan di tempat yang sama.

FIRST VIEWPORT: Header (brand NEVO, judul Pengaturan, chip grup + status sambungan, tombol Tutup). Di bawahnya rail submenu horizontal berbentuk pil. Halaman Koneksi: kolom kiri = figur topologi isometrik hidup (tablet → jalur → gateway → robot) yang menyala sesuai status, dengan kalimat status besar di bawahnya. Kolom kanan = kartu pemulihan kontekstual (pairing kode 6 digit, ambil alih, coba lagi) dan tombol Sambungkan. Formulir jalur dan identitas ada di bawah lipatan.

FORM: Pengaturan nevo (dipatok user, tanpa roll concept-seed) + signature move: figur topologi isometrik (skill anatomy) yang menghidupkan status sambungan. Seed key: none (pinned).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
