# Generator karakter chibi (nurse & patient)

Semua bentuk dibuat dari kode, tanpa aset luar dan tanpa desain manual:
- `lib.js`: helper geometri (limb kapsul meruncing, lathe badan, helai rambut tersapu, cap rambut, decal wajah melengkung, tekstur kanvas).
- `chibi.js`: `buildCharacter(opts)`, preset `NURSE` dan `PATIENT`. Mata anime, alis, blush, mulut, masker berlipit, tali telinga, topi scrub, stetoskop, badge.
- `page.html` + `build.mjs`: membangun di Chrome headless lalu ekspor GLB ke `public/models3d/`.

Rangka sama dengan model lama (`hips, spine, chest, neck, head, upperArm_*, foreArm_*, hand_*, thigh_*, shin_*, foot_*`) dan pivot di posisi yang sama, sehingga IK/pose di `src/world3d/Character.tsx` tetap jalan.
Bedanya, bagian tubuh dibuat sebagai mesh kaku per tulang (bukan satu kulit hasil SDF), jadi tidak ada lagi batas warna bergerigi.

## Anggaran draw call (≤150 per adegan)
Sebelum ekspor, `page.html` menggabung mesh dalam dua langkah:
1. `mergeStatic`: potongan statis digabung per (tulang, sifat material).
2. `toRigidSkinned`: semua potongan bermaterial sama di seluruh tulang digabung jadi satu `SkinnedMesh` berbobot kaku. Tiap vertex 100% ikut tulangnya, jadi gerak sama persis.

Hasilnya: pasien 62 → 17 mesh, perawat 55 → 19 mesh. Node `eye_*`, `mouth*`, dan `mask*` tetap terpisah karena dipakai `Character.tsx`.
`DEBUG=1 node scripts/chibi/build.mjs` mencetak daftar mesh akhir.

Node wajah yang dipakai `Character.tsx`: `eye_L`, `eye_R` (diskalakan untuk kedip/tidur), `mouth`, `mask`, `maskWire`, `maskLoop` (ikut prop `mask`).
Semua mesh membawa `userData.keep = true`, jadi `softify()` tidak mengganti materialnya.

## Membuat ulang
```sh
npm i -D puppeteer-core
node scripts/chibi/build.mjs           # dua-duanya
node scripts/chibi/build.mjs patient   # satu saja
```
Ubah warna/rambut/aksesori lewat preset di akhir `chibi.js` (mis. `hair`, `top`, `pants`, `eye.iris`, `mask`).

Model lama (SDF + vertex color) disimpan di `public/models3d/legacy/`.
