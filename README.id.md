# React UI/UX Tool

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](package.json)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white)](package.json)
[![Lisensi: MIT](https://img.shields.io/badge/Lisensi-MIT-blue.svg)](LICENSE)
[![Local first](https://img.shields.io/badge/local--first-tanpa%20akun%20cloud-6C5CE7)](#keamanan-dan-privasi)

Editor visual untuk tampilan React dan laporan siap cetak yang berjalan di komputermu sendiri. Klik,
geser, dan ketik langsung di halaman; hasilnya disimpan ke JSX/TSX atau file laporan biasa, siap
direview lewat Git.

[English](README.md) · [Panduan pengguna](docs/USER_GUIDE_ID.md) ·
[Kompatibilitas](COMPATIBILITY_MATRIX.md) · [Batasan](KNOWN_LIMITATIONS.md) ·
[Changelog](CHANGELOG.md)

![Editor React dengan project demo, tombol terpilih, dan propertinya](docs/screenshots/canvas-inspector.png)

| Editor | Yang dibuka | Disimpan ke |
| --- | --- | --- |
| [Editor React](#editor-react) | Project React yang sudah ada, atau project baru dari template | JSX/TSX milik project |
| [Studio Laporan](#studio-laporan) | `.report.json`, atau salah satu dari 15 template | `.report.json`, dengan ekspor ke PDF, HTML, CSV, XLSX, dan DOCX |
| [Editor `.yrf`](#file-yrf-waireport-eksperimental) (eksperimental) | File `.yrf` WaiReport yang sudah ada | File `.yrf` yang sama, atau salinannya |

Versi **0.1.0**, untuk pengujian lokal. Paketnya belum ada di npm.

Nama tombol di halaman ini mengikuti mode Bahasa Indonesia, sedangkan gambarnya memakai mode Inggris.

## Mulai cepat

Kamu butuh Node.js `>=22.12.0` (disarankan 24) dan browser desktop terbaru. Tidak perlu Docker,
database, akun cloud, atau API berbayar.

```bash
git clone https://github.com/RaditteAnggoro/react-uiux-tool.git
cd react-uiux-tool
npm install
npm run build
npm start
```

Buka alamat `http://127.0.0.1:<port>` yang muncul di terminal. Hentikan dengan **Ctrl+C**; menutup
tab browser tidak menghentikannya.

Simpan folder ini di luar lokasi yang disinkronkan ke cloud seperti iCloud Drive. Di macOS, iCloud
bisa memindahkan file `node_modules` dan `.git` dari disk, sehingga build dan perintah Git gagal.

![Home dengan pilihan project baru, buka project, dan Studio Laporan](docs/screenshots/home.png)

Untuk mencoba tanpa project sendiri, pilih **Buka Project yang Sudah Ada** lalu buka `fixtures/demo`.

<details>
<summary>Pilihan command line</summary>

```bash
# Pemeriksaan project yang hanya membaca; aplikasinya tidak dijalankan
node dist/cli.js analyze ./fixtures/demo --json
# Buka project
node dist/cli.js open /absolute/path/ke/project-react
# Buka wizard pembuatan project
node dist/cli.js new
# Pilih port dan tampilkan alamat tanpa membuka browser
node dist/cli.js --port 4173 --no-open
node dist/cli.js --help
```

</details>

## Cara kerja yang sama di semua editor

Susunan ketiga editor sama: **Layer**, **Tambah**, dan **File** di kiri, alat di samping canvas,
properti dan palette di kanan.

| Aksi | Caranya |
| --- | --- |
| Pilih beberapa objek | Shift+klik, Ctrl/Command+klik, atau tarik kotak seleksi |
| Geser dan ubah ukuran | Drag; garis bantu muncul di dekat objek lain. Tahan Alt untuk drag tanpa menempel |
| Edit teks di halaman | Klik dua kali |
| Salin, tempel, duplikat, hapus, ubah urutan | Menu klik kanan atau shortcut yang umum |
| Batalkan dan simpan | Ctrl/Command+Z dan Ctrl/Command+S |
| Geser canvas dan zoom | Tahan Spasi lalu drag; Ctrl/Command+scroll |
| Ubah warna | Palette **Warna** dan **Swatch**, atau pipet warna jika browser mendukung |

[Daftar shortcut lengkap](docs/USER_GUIDE_ID.md#11-shortcut-dan-aksesibilitas) dan
[perbedaan tiap editor](docs/USER_GUIDE_ID.md#alat-dan-palette) ada di panduan.

![Dua kartu terpilih dengan menu klik kanan terbuka](docs/screenshots/canvas-actions.png)

## Editor React

```mermaid
flowchart LR
  A[Buka project] --> B[Baca hasil pemeriksaan]
  B --> C[Mulai preview lokal]
  C --> D[Edit di canvas]
  D --> E[Simpan ke JSX/TSX]
  E --> F[Review lewat Git]
```

- **Diperiksa dulu.** Membuka project hanya membaca isinya.
  [Hasil pemeriksaan](docs/screenshots/analysis.png) menampilkan framework, route, component, dan apa
  yang bisa diedit. Aplikasinya baru berjalan setelah kamu klik **Mulai preview lokal**.
- **Bekerja di draft.** Perubahan tetap di draft, dengan Undo/Redo dan pemulihan, sampai kamu pilih
  **Simpan**. Edit dari luar di baris terpisah dipertahankan; yang bertumpuk ditampilkan sebagai
  konflik.
- **Yang terlihat itu yang disimpan.** Menggeser atau meratakan objek menerapkan margin asli di
  halaman yang terbuka. Component yang mengabaikan posisinya kembali ke tempat semula disertai
  peringatan.
- **Tambah objek.** **Tambah** berisi elemen dasar dan component reusable dari project-mu.
- **Pakai warna project.** **Swatch** menampilkan variabel CSS project, dan objek menyimpan
  referensinya, misalnya `var(--brand)`.
- **Buka beberapa tampilan.** Hingga tiga halaman atau component terbuka di tab, dengan lebar
  desktop, tablet, atau mobile. Board menampilkan component dalam beberapa keadaan.
- **Mulai project baru.** **Buat Project Baru** menulis aplikasi TypeScript Vite React atau Next.js
  App Router: Blank, Business Dashboard, Data Entry/Form, atau Operations Console, dengan plain CSS,
  CSS Modules, atau Tailwind v4. `npm install` kamu jalankan sendiri.

| Tambah component | Pakai warna project |
| --- | --- |
| ![Panel Tambah dengan elemen dasar dan component project](docs/screenshots/component-palette.png) | ![Palette Swatch dengan variabel warna project](docs/screenshots/color-swatches.png) |

**Perlu diketahui**

- Style Tailwind dan PostCSS tidak tampil di canvas, karena preview tidak menjalankan konfigurasi
  Vite dan PostCSS milik project. Ada pemberitahuan untuk itu.
- Canvas visual bekerja untuk project Vite dan React sejenis yang punya `index.html`. Project Next.js
  bisa diperiksa, dan **Mulai runtime Next.js** menampilkan source yang sudah disimpan.
- JSX yang berulang atau dibuat oleh kode dikunci, disertai alasannya. Hook dan logic event tetap di
  kode.
- Untuk membuka menu atau pindah tab di dalam sebuah layar, buka layarnya dari **File** lalu aktifkan
  **Interaksi** di atas canvas.
- **Info → Design token global** adalah satu-satunya edit di luar draft: nilainya ditulis saat kamu
  menerapkan diff yang sudah direview.

## Studio Laporan

Studio Laporan (Report Studio) dipakai untuk mendesain invoice, statement, surat, dan halaman cetak
lain. Pilihannya terpisah di Home dan bekerja di folder yang kamu pilih.

![Studio Laporan dengan template invoice dan judul terpilih](docs/screenshots/report-studio.png)

- Letakkan teks, field, tabel, chart, gambar, garis, barcode Code 128, dan QR code dengan ukuran
  milimeter. Jatuhkan atau tempel gambar di halaman, lalu tambahkan nomor halaman dan kolom tanda tangan.
- Cetak tanda tangan atau logo dari data, watermark DRAFT atau COPY, tanggal cetak, dan jumlah uang
  dalam huruf (terbilang). Grafik memakai nilai yang diketik atau baris data kamu.
- Muat CSV, TSV, atau XLSX sebagai data contoh, lalu periksa hasilnya di **Pratinjau**. Data contoh
  tetap di tab browser.
- Sisipkan halaman PDF sebagai gambar, atau ambil teks sederhana dari PDF sebagai objek yang bisa
  diedit (eksperimental, tanpa OCR).
- Kelompokkan dan kunci objek, tautkan laporan lain, simpan **Gaya** bernama, dan simpan **Potongan
  pakai ulang** untuk laporan berikutnya.
- Ekspor ke PDF, HTML, CSV, XLSX, dan DOCX. Batas tiap format berbeda, jadi periksa peringatan, baris,
  dan totalnya.

### Teks di sekitar objek

Teks bisa mengalir di sekitar gambar, kotak, chart, atau barcode dengan pilihan **Kotak**, **Atas dan
bawah**, **Rapat**, atau **Tembus**. Objek juga bisa di depan atau di belakang teks. **Ikuti gambar** membuat kontur dari gambar
transparan, dan titiknya bisa kamu geser. Desain, pratinjau, HTML, dan PDF memotong baris di kata yang
sama.

![Teks artikel yang mengikuti garis luar gambar balon](docs/screenshots/report-text-wrap.png)

Editor React juga punya sebagian besar pilihan ini dan menulisnya sebagai CSS. Lihat
[pilihan mana yang tersedia di tiap editor](docs/USER_GUIDE_ID.md#teks-di-sekitar-objek).

### File `.yrf` WaiReport (eksperimental)

Buka file `.yrf` yang sudah ada, lihat seluruh halamannya, lalu geser, ratakan, atau edit objek yang
didukung. Objek dengan script dan objek yang belum didukung dilindungi.

![Contoh surat jalan di editor .yrf](docs/screenshots/report-yrf.png)

**Simpan** mengubah file yang dibuka setelah pemeriksaan konflik dan **tidak membuat backup**.
**Simpan salinan** di Kode menulis file `.edited` terpisah. Tampilan desainnya perkiraan dan belum
dibandingkan dengan hasil WaiReport, jadi periksa di sana sebelum dipakai untuk bisnis.

Selengkapnya: [Studio Laporan langkah demi langkah](docs/USER_GUIDE_ID.md#14-report-studio-membuat-dan-mengubah-laporan) ·
[kemampuan format](docs/REPORT_STUDIO_FILE_FORMATS.md) ·
[checklist rilis dan pemulihan](docs/REPORT_STUDIO_RELEASE_CHECKLIST.md)

## Keamanan dan privasi

- Server lokal hanya menerima koneksi di `127.0.0.1` dan memeriksa session, Host, dan Origin.
- Tidak ada telemetry, commit, push, atau deploy otomatis. File tetap di komputermu.
- Sebelum menyimpan, tool memeriksa bahwa file belum berubah sejak dibaca.
- Preview menjalankan kode aplikasimu setelah kamu klik. Panggilan jaringan dan efek lain dari kode itu
  tidak di-sandbox, jadi buka hanya project yang kamu percaya.

Baca [SECURITY.md](SECURITY.md) sebelum mengubah cara kerjanya.

## Sudah diuji di

CI menjalankan tes unit dan build di Linux, Windows, dan macOS dengan Node 22 dan 24, serta tes browser
Chromium dengan Node 24. Pemakaian manual tercatat di macOS dan Windows. Browser lain dan ChromeOS belum
tercakup. [Matriks kompatibilitas](COMPATIBILITY_MATRIX.md) menunjukkan apa yang sudah diperiksa untuk
tiap framework dan library.

## Dokumentasi

| Topik | Baca |
| --- | --- |
| Memakai aplikasi | [Panduan pengguna](docs/USER_GUIDE_ID.md) · [English user guide](docs/USER_GUIDE_EN.md) |
| Yang didukung dan yang belum | [Kompatibilitas](COMPATIBILITY_MATRIX.md) · [Batasan](KNOWN_LIMITATIONS.md) · [Benchmark](BENCHMARKS.md) |
| Development | [Panduan pengujian](docs/TESTING.md) · [Status implementasi](IMPLEMENTATION_STATUS.md) · [Keamanan](SECURITY.md) |
| Lisensi | [Lisensi MIT](LICENSE) · [Lisensi pihak ketiga](THIRD_PARTY_NOTICES.md) · [Notice](NOTICE.md) |

Aplikasinya tersedia dalam Bahasa Indonesia dan Inggris, dengan tema terang dan gelap. Di Home ada
[panduan interaktif](docs/screenshots/user-guide.png).

## Development

```bash
npm run dev               # Jalankan dari source
npm run typecheck
npm test
npm run build
npx playwright install chromium   # Hanya pertama kali
npm run test:e2e
npm run benchmark
npm run docs:check        # Tautan dokumentasi
npm run notices:check     # Lisensi pihak ketiga
npm run docs:screenshots  # Ambil ulang gambar di README ini
```

| Folder | Isi |
| --- | --- |
| `src/engine` | Analisis project dan edit source |
| `src/reports` | Layout, template, dan ekspor laporan |
| `src/server` | Server lokal dan preview |
| `src/templates` | Template project baru |
| `studio/src` | Tampilan aplikasi dan teksnya |
| `fixtures/demo` | Project demo yang ada di gambar |

## Rencana berikutnya

Ini rencana, belum tersedia:

- Baris tabel laporan yang mengikuti isinya, dan font tertanam.
- Preview lewat dev server project, termasuk Tailwind, dengan persetujuan terpisah.
- Edit class Tailwind dan dukungan untuk lebih banyak component library.
- Membuat laporan dari command line.

Fase dan syarat selesainya ada di [roadmap](docs/ROADMAP.md).

## Inspirasi dan kredit

Project independen yang terinspirasi oleh [Y[wai] / waiVSCode](https://marketplace.visualstudio.com/items?itemName=corernd.wai-vscode),
[Codux](https://www.codux.com/), [Onlook](https://github.com/onlook-dev/onlook),
[Puck](https://github.com/puckeditor/puck), [Storybook](https://storybook.js.org/),
[React Grab](https://github.com/aidenybai/react-grab), [Craft.js](https://github.com/prevwong/craft.js),
[SculptUI](https://github.com/sculptui/vscode), serta [Plasmic](https://github.com/plasmicapp/plasmic).
Referensi desain juga mencakup [ts-morph](https://github.com/dsherret/ts-morph),
[Recast](https://github.com/benjamn/recast), dan [dnd-kit](https://github.com/clauderic/dnd-kit).
Project tersebut bukan sponsor atau afiliasi. Halaman
[inspirasi dan kredit](INSPIRATION.md) menjelaskan hal yang dipelajari serta bagian
yang tidak digunakan. Lihat [NOTICE.md](NOTICE.md) untuk asal-usul project dan
[daftar lisensi pihak ketiga](THIRD_PARTY_NOTICES.md) untuk seluruh versi package
yang dikunci. Implementasi asli berlisensi **MIT © 2026 RA**.
