# Roadmap React UI/UX Tool

Disusun 20 Desember 2026 dari audit commit `73debd8` dan perbandingan 35 repo GitHub.
Status: **F0 dan F1 sudah dikerjakan** pada 20 Desember 2026 dan lolos CI di Linux, Windows, dan macOS.
Sebagian besar F4 sudah dikerjakan pada 24 Desember 2026; command palette belum ada.
F2, F3, dan F5–F7 masih usulan. Nomor versi adalah target, bukan janji rilis.

## Arah

1. **Hasil report bisa dipercaya.** Yang terlihat di Desain sama dengan Pratinjau dan PDF.
2. **Edit terasa langsung.** Klik, ubah, lihat hasilnya, tanpa mengetik nama properti.
3. **Preview memakai aplikasi asli**, termasuk config, Tailwind, dan plugin project.

Yang tetap dijaga: local-first, tanpa telemetry, analisis awal hanya membaca, penulisan
memakai hash dan atomic write, serta tidak ada commit atau push otomatis.

## Ringkasan fase

Ukuran relatif: S kecil, M sedang, L besar.

| Fase | Hasil untuk pengguna | Ukuran | Bergantung pada | Target |
| --- | --- | --- | --- | --- |
| F0 | CI hijau dan teks UI benar | S | – | 0.2 |
| F1 | Invoice PDF terbaca dan sama dengan Desain | M | – | 0.2 |
| F2 | Satu mesin layout, baris tabel mengikuti isi, font tertanam | L | F1 | 0.3 |
| F3 | Data report lebih lengkap, Excel bisa dihitung | M | F2 untuk grup; sisanya F1 | 0.3 |
| F4 | Edit teks di canvas, inspector visual, panel layer | L | F0 | 0.4 |
| F5 | Preview lewat dev server project | L | Spike F5.0 | 0.5 |
| F6 | Editor class Tailwind | M | F4, F5 | 0.5 |
| F7 | CLI report, MCP lokal, printer label | M | F2, F4 | Setelah 0.5 |

```mermaid
flowchart LR
  F0[F0 CI dan teks] --> F4[F4 Edit langsung]
  F1[F1 PDF benar] --> F2[F2 Mesin layout] --> F3[F3 Data report]
  S[F5.0 Spike] --> F5[F5 Dev server]
  F4 --> F6[F6 Tailwind]
  F5 --> F6
  F2 --> F7[F7 CLI, MCP, label]
  F4 --> F7
```

Jalur report (F1–F3) dan jalur editor (F4) menyentuh file berbeda, jadi bisa berjalan
bersamaan. F4 dan F6 tidak, karena sama-sama mengubah inspector.

## F0 — CI dan teks UI

| Pekerjaan | File |
| --- | --- |
| Kunci `THIRD_PARTY_NOTICES.md` ke LF | `.gitattributes` |
| Ganti teks "langsung disimpan" agar sesuai alur draft, EN dan ID | [i18n.ts](../studio/src/i18n.ts) |
| Terjemahkan tooltip tombol preview dan label `SELECTED` | [App.tsx](../studio/src/App.tsx), [preview.ts](../src/server/preview.ts) |
| Hilangkan konfirmasi keluar jika tidak ada draft | [App.tsx](../studio/src/App.tsx) |

**Selesai jika** sembilan job CI hijau dan mode Indonesia tidak lagi menampilkan teks
Inggris di titik tersebut.

## F1 — Output report yang benar

| Pekerjaan | File |
| --- | --- |
| Beri jarak label dan nilai sesuai ukuran font; sekarang bertumpuk | [pdf.ts](../src/reports/formats/pdf.ts) |
| Terapkan rata kanan dan tengah untuk teks, field, dan nomor halaman di PDF | [pdf.ts](../src/reports/formats/pdf.ts) |
| Samakan urutan label dan nilai di Desain, HTML, dan PDF | [print-html.ts](../src/reports/renderers/print-html.ts) |
| Tampilkan section di Desain sesuai urutan cetak | [ReportStudio.tsx](../studio/src/features/report-studio/ReportStudio.tsx) |
| Sejajarkan judul kolom angka dengan nilainya | [pdf.ts](../src/reports/formats/pdf.ts) |
| Ikuti bahasa dokumen untuk "Page X of Y" | [templates.ts](../src/reports/core/templates.ts) |

**Selesai jika** tes memeriksa koordinat label dan nilai di PDF, semua 15 template diekspor
dengan data contoh tanpa teks bertumpuk, dan urutan section sama di ketiga tampilan.

## F2 — Satu mesin layout

HTML dan PDF sudah berbagi [pagination.ts](../src/reports/core/pagination.ts), tetapi
masing-masing masih menghitung posisi isi sendiri. Canvas Desain tidak memakainya.

1. **F2.0 Spike font.** Bandingkan cara mengukur dan menanam font. Catat lisensi, ukuran
   paket, dan hasil untuk aksara Latin diperluas, Jepang, dan Arab. Dependency baru
   hanya masuk setelah tinjauan lisensi dan pembaruan notices.
2. **F2.1 Hasil layout bersama.** Satu fungsi menghasilkan daftar kotak dan baris teks
   dengan posisi final dalam mm.
3. **F2.2 Pindahkan PDF, lalu HTML, lalu canvas** ke hasil tersebut, satu per satu.
4. **F2.3 Tinggi baris otomatis**, termasuk baris yang melewati batas halaman.
   Paragraf pada section biasa sudah turun baris di PDF (24 Desember 2026), tetapi tinggi
   kotaknya belum menyesuaikan.
5. **F2.4 Font tertanam** di PDF.

**Selesai jika** posisi elemen antar-renderer berselisih paling banyak 0,5 mm pada semua
template, deskripsi panjang tampil utuh, dan ekspor 20.000 baris tidak lebih lambat dari
dua kali baseline. Baseline audit: sekitar 1,4–1,6 detik per format di satu Mac yang
sedang dipakai, jadi ukur ulang sebelum mulai.

## F3 — Data dan ekspor report

| Pekerjaan | Catatan |
| --- | --- |
| Tipe angka dan tanggal di XLSX | Nilai seperti `001234` harus tetap teks; tentukan dari tipe kolom, bukan tebakan |
| Data contoh untuk setiap template | Invoice baru langsung terlihat terisi |
| Thumbnail template | Dirender dari template asli |
| Sort dan filter dataset | Sebelum grouping |
| Grup bertingkat dengan subtotal | Sekarang satu tingkat; setelah F2 |
| ~~Fungsi terbilang dan format Rupiah~~ (selesai: tombol **Terbilang**, `TERBILANG()`) | Uji nol, negatif, desimal, dan triliunan |

**Selesai jika** kolom jumlah di Excel bisa di-SUM, total tiap tingkat grup cocok dengan
perhitungan terpisah, dan report lama tetap terbuka tanpa perubahan.

## F4 — Edit langsung di canvas

Setiap fitur memindahkan bagiannya keluar dari `App.tsx` (6.063 baris) ke
`studio/src/features/`. Tidak ada refactor besar yang berdiri sendiri.

1. **F4.1 Simpan dengan ⌘S / Ctrl+S** dan command palette.
2. **F4.2 Panel layer JSX**; daftar file tetap ada di tab File.
3. **F4.3 Edit teks dengan klik dua kali**, hanya untuk teks literal yang aman.
4. **F4.4 Inspector visual** untuk spacing, warna, tipografi, border, dan flex. Input
   nama properti tetap tersedia sebagai mode lanjutan.
5. **F4.5 Rapikan tampilan**: ukuran teks minimum 12 px, satu tombol keluar, dan satu
   toolbar di Report Studio.

**Selesai jika** mengganti judul dan padding bisa dilakukan tanpa mengetik nama properti,
semuanya bisa dijalankan dengan keyboard, dan elemen dinamis tetap terkunci dengan alasan jelas.

## F5 — Preview lewat dev server project

Pemetaan source di [preview.ts](../src/server/preview.ts) sudah berbentuk plugin Vite,
jadi bisa dipisah. Preview terisolasi yang sekarang tetap menjadi pilihan bawaan.

1. **F5.0 Spike.** Pasang plugin di satu project Vite + Tailwind v4. Buktikan klik menuju
   source, draft tampil, dan isi form bertahan setelah edit.
2. **F5.1 Model kepercayaan.** Perbarui [SECURITY.md](../SECURITY.md). Mode ini menjalankan
   config project, jadi perlu persetujuan terpisah dari preview biasa.
3. **F5.2 Plugin dan koneksi Studio** dengan token sesi serta cek Host dan Origin.
4. **F5.3 HMR untuk edit source**, dengan reload penuh sebagai cadangan.
5. **F5.4 Next.js**, setelah jalur Vite stabil.

**Berhenti dan tinjau ulang jika** spike tidak bisa menampilkan draft tanpa menulis file,
atau token sesi bisa dibaca oleh kode aplikasi.

**Selesai jika** project Tailwind tampil sama dengan `npm run dev` miliknya dan edit style
tidak mengosongkan form.

## F6 — Editor class Tailwind

Ganti hanya class untuk properti yang diubah dan pertahankan `md:`, `hover:`, serta
urutan lain. Mulai dari string literal, lalu `cn()` dan `clsx()`, terakhir `cva()`.
Ekspresi yang tidak pasti tetap ditolak.

**Selesai jika** diff hanya menyentuh class yang dipilih pada fixture positif, dan fixture
negatif ditolak tanpa mengubah file.

## F7 — Otomasi dan perluasan

- `report render` dan `report doctor` di CLI, agar report bisa dibuat dari script.
- MCP lokal opsional: agent membaca elemen terpilih dan mengusulkan **draft**. Simpan
  tetap dilakukan pengguna.
- ZPL dan ESC/POS, setelah ada printer target untuk uji fisik.
- Impor JRXML, jika ada kebutuhan nyata.

## Keputusan yang perlu diambil

| Keputusan | Sebelum | Saran |
| --- | --- | --- |
| Posisi label field | F1 | Di atas nilai, seperti Desain dan PDF. Tampilan HTML akan berubah |
| Urutan section di Desain | F1 | Ikuti urutan cetak, tanpa mengubah file tersimpan |
| Versi skema report | F3 | Tetap v1 untuk properti opsional; v2 dengan migrasi jika struktur berubah. Validator sekarang hanya menerima v1 |
| Dependency font | F2.1 | Putuskan dari hasil spike |
| Publikasi npm | Akhir 0.2 | Tunda sampai F1 selesai |

## Risiko

| Risiko | Penanganan |
| --- | --- |
| Mesin layout mengubah report yang sudah dipakai | Simpan hasil semua template sebelum F2 dan bandingkan tiap langkah |
| Dev server menjalankan kode project | Persetujuan terpisah; preview terisolasi tetap bawaan |
| Dua jalur berjalan sekaligus lalu saling menimpa | Satu jalur per kelompok file; jangan paralelkan F4 dan F6 |
| Menyalin kode berlisensi AGPL | Pelajari perilakunya saja. Webstudio, stagewise, dan ReportBro memakai AGPL |

## Di luar roadmap ini

Cloud atau akun, kolaborasi real-time, model AI bawaan, dan klaim kecocokan dengan renderer
WaiReport tanpa bukti dari vendor.

## Aturan setiap fase

Jalankan `npm run typecheck`, `npm test`, `npm run build`, dan tes Playwright terkait.
Perbarui [matriks kompatibilitas](../COMPATIBILITY_MATRIX.md), [batasan](../KNOWN_LIMITATIONS.md),
[changelog](../CHANGELOG.md), dan katalog EN/ID jika perilaku berubah.

Rujukan: [audit fitur](FEATURE_AUDIT_AND_CODE_REFERENCES.md) ·
[keputusan library report](REPORT_STUDIO_LIBRARY_DECISION.md) ·
[Glide](https://github.com/SrivarsanK/Glide) · [pdfme](https://github.com/pdfme/pdfme) ·
[ferroreport](https://github.com/cristianEncarnacion/ferroreport)
