# React UI/UX Tool

Visual studio React yang berjalan lokal: analisis JSX/TSX asli, preview aplikasi yang
didukung, dan edit visual tervalidasi yang disimpan ke source untuk direview melalui Git.

[English](README.md) · [Panduan Bahasa Indonesia](docs/USER_GUIDE_ID.md) ·
[English user guide](docs/USER_GUIDE_EN.md) · [Compatibility](COMPATIBILITY_MATRIX.md) ·
[Batasan](KNOWN_LIMITATIONS.md) · [Benchmark](BENCHMARKS.md) ·
[Lisensi](LICENSE) · [Lisensi pihak ketiga](THIRD_PARTY_NOTICES.md) ·
[Changelog](CHANGELOG.md) · [Inspirasi & kredit](INSPIRATION.md) ·
[GitHub](https://github.com/RaditteAnggoro/react-uiux-tool)

Versi **0.1.0**, disiapkan untuk pengujian lokal. Paket belum dipublikasikan ke npm.
Source project tetap berupa React
biasa dan dapat diedit lewat VS Code.

![Studio lokal dengan Canvas demo dan Inspector](docs/screenshots/canvas-inspector.png)

## Report Studio: membuat dan mengubah laporan

**Report Studio adalah workspace tersendiri di Home** untuk membuat laporan atau
membuka folder laporan yang sudah ada. Semua pekerjaan berlangsung lokal pada file yang
kamu pilih. Dalam bahasa Indonesia, namanya di aplikasi adalah **Studio Laporan**. Nama
tombol di bawah mengikuti mode Indonesia, sedangkan gambarnya memakai mode Inggris.

![Launcher Report Studio: buka laporan yang ada atau buat baru](docs/screenshots/report-start.png)

![Kanvas desain dan properti Report Studio](docs/screenshots/report-studio.png)

```mermaid
flowchart LR
  Home[Home: Studio Laporan] --> Start[Buka laporan yang ada atau Buat laporan baru]
  Start --> Folder[Pilih folder laporan]
  Folder --> Open[Pilih laporan dari daftar]
  Folder --> New[Buat dari template]
  Open --> Design[Desain: pilih, drag dan resize]
  New --> Design
  Design --> Palette[Tambah objek, lalu ubah di panel kanan]
  Palette --> Save[Simpan ke file asli]
  Save --> Check[Pratinjau dan periksa hasil]
```

**Peta workspace** (ilustrasi):

```text
┌─────────────────┬──────────────────────────┬────────────────────┐
│ Layer · Tambah  │ Desain · Kode · Pratinjau│ Objek terpilih     │
│ File · Data     │                          │ Transform, isi     │
│ Text / Field    │     Halaman laporan      │ Teks, tampilan     │
│ Box / Line      │     pilih dan drag       │ Tata letak         │
└─────────────────┴──────────────────────────┴────────────────────┘
```

**Coba dalam enam langkah:**

1. Pilih **Studio Laporan** di Home, lalu **Buka laporan yang ada** atau **Buat laporan baru**.
2. **Buka laporan yang ada** membuka dialog folder. Setelah memilih folder, buka
   laporan dari daftar. Pada **Buat laporan baru**, gunakan **Pilih folder laporan**
   di sidebar untuk mengubah folder tujuan, lalu pilih template. Lokasi awalnya
   adalah folder terakhir atau `Documents/React UIUX Reports`.
3. Di **Desain**, pilih objek. Gunakan **Tambah** di kiri untuk menambah objek lewat klik
   atau drag-and-drop, dan panel kanan untuk mengubah nilai dan ukuran yang didukung.
4. Gunakan **Kode** untuk melihat atau mengedit source yang didukung, dan **Pratinjau**
   untuk memeriksa hasil native dengan data contoh. Simpan sebelum keluar.
5. Untuk laporan native, pilih **Simpan** dan bila perlu ekspor PDF, HTML, CSV, XLSX,
   atau DOCX. Untuk `.yrf`, **Simpan** memperbarui file asli yang dibuka setelah cek
   konflik hash dan **tanpa backup**. **Simpan salinan** di Kode menulis file `.edited`
   yang terpisah.
6. Gunakan perataan di kanan dan tab **Layer** di kiri. Objek dikelompokkan per band dengan
   objek teratas di urutan pertama, jadi objek yang tertutup di canvas tetap bisa dipilih.

| Format | Yang bisa dilakukan | Yang perlu diperiksa |
| --- | --- | --- |
| Native `.report.json` | Mulai dari 15 template atau desain tersimpan. Edit teks, field, tabel, chart, gambar, Code 128 dan QR, kelompokkan dan kunci objek, tautkan laporan lain, lalu preview dan ekspor. | Setiap format ekspor memiliki batas berbeda; periksa warning, baris, dan total. |
| WaiReport `.yrf` (eksperimental) | Buka file existing dengan seluruh halaman terlihat. Geser, ratakan, dan edit banyak objek yang didukung, dengan Undo/Redo, lalu simpan ke file asli atau sebagai salinan. | Simpan ke file asli tidak membuat backup; objek scripted/unsupported dilindungi. Desain bersifat perkiraan dan belum dibandingkan dengan hasil WaiReport. Periksa di sana sebelum dipakai untuk bisnis. |
| CSV, TSV, XLSX, PDF sebagai input | Petakan kolom menjadi data contoh. Sisipkan halaman PDF sebagai gambar, atau ambil teks sederhana sebagai objek yang bisa diedit (eksperimental). | Data contoh tersimpan di tab browser. Ekstraksi teks tidak memakai OCR. |
| PDF, HTML, CSV, XLSX, DOCX sebagai output | Ekspor laporan native ke format ini. | Ini file output, bukan format desain yang otomatis dapat diedit kembali; hasil tiap format berbeda. |

Baca [panduan Report Studio langkah demi langkah](docs/USER_GUIDE_ID.md#14-report-studio-membuat-dan-mengubah-laporan),
[kemampuan format](docs/REPORT_STUDIO_FILE_FORMATS.md), [batasan yang diketahui](KNOWN_LIMITATIONS.md),
serta [checklist rilis dan pemulihan](docs/REPORT_STUDIO_RELEASE_CHECKLIST.md).

## Yang dapat dilakukan

Saat ini ada dua workspace: editor project React yang dijelaskan di sini dan
[Report Studio](#report-studio-membuat-dan-mengubah-laporan).

**Yang terlihat di canvas sama dengan yang disimpan.** Menggeser, memindahkan dengan
panah, atau meratakan objek menerapkan margin asli pada halaman yang terbuka, mengukur
hasilnya, lalu menyimpan nilai itu. Component yang mengabaikan posisinya kembali ke
tempat semula disertai peringatan.

- Membuka project React tanpa menjalankannya, lalu menjelaskan hasil pemeriksaan.
- Menampilkan screen nyata dan component reusable setelah satu klik **Mulai preview lokal**.
- Merender Desktop pada lebar 1280 px lalu menskalakannya agar pas. Lebar tablet, mobile,
  dan panel tersedia, dan zoom tidak mengubah layout.
- Membuka hingga tiga tab halaman/component. Pindah tab mempertahankan draft, pilihan,
  inspector, zoom, dan posisi scroll.
- Memilih kontrol gabungan sebagai satu objek (`Form.Field`, date/range). Cmd/Ctrl+klik,
  Shift+klik, atau kotak seleksi memilih beberapa objek, dan hingga 100 objek pindah dalam
  satu langkah.
- Menambah, menyalin, memindahkan, meratakan, mengubah, dan menghapus objek yang didukung.
- Menerapkan gaya siap pakai (Judul, Teks isi, Redup, Aksen, Kartu, Bahaya) dari
  pilihan **Preset** di panel kanan ke objek terpilih. Gaya masuk ke draft seperti edit lain.
- Mengumpulkan perubahan dalam draft dengan Undo/Redo dan pemulihan, lalu menyimpannya ke
  JSX/TSX biasa. Edit dari luar pada baris terpisah dipertahankan; yang bertumpuk
  ditampilkan sebagai konflik.
- Mencoba keadaan component lewat Board: props literal, args Storybook, dan provider lokal.
- Menaruh menu bisnis di **File** dan hanya menawarkan component visual reusable di
  **Tambah**.
- Berjalan lokal tanpa login cloud atau push Git otomatis.

```mermaid
flowchart LR
  A[Buka project] --> B[Baca hasil pemeriksaan]
  B --> C[Mulai preview lokal]
  C --> D[Pilih atau tambah objek]
  D --> E[Ubah, pindah, ratakan, atau hapus]
  E --> F[Source diperiksa dan disimpan]
  F --> G[Review dan test dengan Git]
```

## Menjalankan di lokal

Disarankan Node.js 24; minimum package `>=22.12.0`. Siapkan terminal dan browser desktop
terbaru. Tidak perlu Docker, Electron, database, akun cloud, atau API berbayar.

CI berjalan di Linux, Windows, dan macOS: tes unit dan build pada Node 22 dan 24, serta
alur browser Chromium pada Node 24. Pemakaian manual tercatat di macOS dan Windows.
Browser lain dan ChromeOS belum tercakup.

```bash
cd /path/ke/react-uiux-tool
npm install
npm run build
npm start
```

Buka alamat `http://127.0.0.1:<port>` yang muncul di terminal. Hentikan dengan
**Ctrl+C**; menutup tab browser tidak menghentikan service Node. Untuk development,
gunakan `npm run dev`.

Simpan folder ini di luar lokasi yang disinkronkan ke cloud seperti iCloud Drive. Di macOS,
iCloud bisa memindahkan file `node_modules` dan `.git` dari disk, sehingga build dan perintah
Git gagal.

```bash
# Analisis read-only, tidak menjalankan aplikasi target
node dist/cli.js analyze ./fixtures/demo --json
# Buka project tertentu
node dist/cli.js open /absolute/path/ke/project-react
# Buka wizard pembuatan project
node dist/cli.js new
# Pilih port dan tampilkan URL tanpa membuka browser
node dist/cli.js --port 4173 --no-open
node dist/cli.js --help
```

## Uji alur edit pertama

1. Pilih Bahasa Indonesia atau English, lalu buka project React existing tepercaya.
2. Periksa hasil pemeriksaan project dan mulai preview lokal secara eksplisit.
3. Pilih elemen tetap di Design. Ubah teks, ukuran, atau warnanya di kanan lalu tekan
   Enter. Perubahan masuk ke draft; file source belum berubah sampai kamu memilih **Simpan**.
4. Pilih container di canvas atau **Layer**, lalu tambahkan component reusable atau elemen
   visual dasar dari **Tambah**. Kamu juga dapat menariknya langsung ke gambar.
5. Drag objek terpilih, gunakan ikon perataan, atau tekan panah untuk 1 px
   (Command/Ctrl+panah untuk 8 px). Delete/Backspace menghapus objek. Command/Ctrl+Z
   membatalkan perubahan draft; tambahkan Shift, atau tekan Command/Ctrl+Y, untuk mengulangi.
6. Canvas mengikuti draft. Pilih **Simpan** untuk menulis source, atau
   **⋯ → Buang draft** untuk membatalkan. Pada project nyata, review hasil file
   melalui Git sebelum push.

## Membuat dan membuka project

**Buat Project Baru** membuat aplikasi TypeScript Vite React atau Next.js App Router di
folder kosong yang dipilih. Template: Blank, Business Dashboard, Data Entry/Form, dan
Operations Console. Styling: plain CSS, CSS Modules, atau Tailwind v4. Review daftar
file/dependency terlebih dahulu. Pembuatan hanya menulis file; jalankan `npm install`
dan `npm run dev` sendiri ketika siap.

**Buka Project yang Sudah Ada**: gunakan folder picker jika tersedia atau masukkan
absolute path. Analisis awal bersifat read-only dan menunjukkan framework/route,
component, source element, props, behavior, styling, editability, Git state, cakupan
scan, dan warning. Analisis tidak mengeksekusi kode aplikasi.

Klik **Mulai preview lokal** adalah satu-satunya persetujuan; tidak ada modal kedua.

Preview yang disetujui memakai mesin Vite internal untuk project React dengan
`index.html`. Penanda source hanya di memori, tidak mengubah file project. Script dan
dynamic config Vite/PostCSS project tidak dijalankan, sehingga **style Tailwind dan
PostCSS tidak tampil di canvas**; ada pemberitahuan untuk itu. Periksa style tersebut
lewat dev server project sendiri. Alias umum dari
tsconfig/jsconfig dan alias literal Vite/Webpack dibaca secara statis. Saat component
hasil pemeriksaan dipilih, tampilan Design terpisah dibuka dan provider
context lokal yang dipakai langsung melalui hook dicari otomatis. Alias dinamis,
plugin, setup runtime bertingkat, asset, atau environment khusus tetap mungkin
memerlukan setup manual.
Next.js App/Pages dapat dianalisis statis. **Mulai runtime Next.js** menjalankan
server dev lokal setelah dependensi tersedia. Runtime memuat source tersimpan, jadi draft
tampil di sana setelah Simpan. Gunakan path konkret untuk rute dinamis; source rute bisa
ditampilkan di samping halaman.
Baca [matrix](COMPATIBILITY_MATRIX.md).

## Batasan edit

- Edit text/props/class/inline style tetap menghasilkan perubahan source kecil.
  Penambahan elemen dasar dapat mengisi nilai yang diperiksa dan mereferensikan
  function event yang sudah ada dalam scope; tool tidak membuat business logic baru.
  Hook dan logic lain tetap dimiliki source code.
- Tambah/pindah/ratakan/hapus hanya untuk struktur tetap yang lolos pemeriksaan.
  Ada alternatif tombol untuk keyboard. JSX berulang atau tidak jelas
  dikunci dengan alasan yang jelas. JSX bersyarat menerima perubahan teks dan properti sederhana.
- **Tambah** hanya menampilkan component visual reusable; business view, page,
  screen, dan route tetap berada di **File**. Drag ke container yang valid menambahkan
  JSX dan import otomatis. Bagian JSX terpilih dapat disalin sambil
  mengganti nilai literal `id`, `name`, `fromName`, `toName`, atau `*Id`.
- Panel kanan membaca kontrak aman dari TypeScript props dan default destructuring
  JavaScript. Literal string/number/boolean dapat ditambah, nilai union menjadi
  pilihan, dan callback event dapat dihubungkan ke function yang sudah ada dalam
  scope. Method React dan logic handler baru tetap dikelola source.
- Edit visual yang didukung masuk ke draft; **Perubahan** menampilkan objek yang berubah
  dan mengikuti Undo/Redo. **Simpan** menulis draft setelah memeriksa hash dan path;
  **Save & Build** juga menjalankan build project. Review hasilnya melalui Git sebelum
  push; tool tidak melakukan commit atau push otomatis.
- Custom property CSS yang dideklarasikan satu kali di `:root` teratas dapat diubah lewat
  **Info → Design token global**. Ini pengecualian dari draft: nilainya ditulis saat kamu
  menerapkan diff yang sudah direview.
- Aktifkan **Interaksi** di atas canvas untuk membuka menu atau pindah tab di aplikasimu,
  lalu edit yang tampil. Screen juga bisa dibuka dari **File**.

![Component project reusable dan elemen visual yang mudah dikenali](docs/screenshots/component-palette.png)

## Tur aplikasi

| Mulai dan pelajari | Periksa sebelum menjalankan |
| --- | --- |
| ![Home dan Panduan Pengguna](docs/screenshots/home.png) | ![Pemeriksaan project](docs/screenshots/analysis.png) |
| **Panduan interaktif** | **Edit tampilan** |
| ![Panduan interaktif](docs/screenshots/user-guide.png) | ![Canvas dan Inspector](docs/screenshots/canvas-inspector.png) |

| Launcher laporan | Edit laporan |
| --- | --- |
| ![Launcher Report Studio](docs/screenshots/report-start.png) | ![Canvas Report Studio](docs/screenshots/report-studio.png) |

## Keamanan dan privasi

- Controller hanya di `127.0.0.1`, memakai session authorization serta pemeriksaan
  Host/Origin. Tidak ada telemetry, auto-commit, push GitHub, atau deploy.
- Preview menjalankan kode aplikasi setelah satu klik **Mulai preview lokal**. Isolated
  Design mengarahkan request service fetch/XHR ke mock lokal kosong; efek mount dan
  panggilan jaringan lain tidak di-sandbox.

Bahasa EN/ID dan theme light/dark/system ada di header. Theme Studio tidak menulis
ulang CSS target. Bantuan membuka panduan lokal. Baca [SECURITY.md](SECURITY.md).

## Pemeriksaan development

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run benchmark
# Tautan dokumentasi, lisensi pihak ketiga, dan pembuatan ulang gambar
npm run docs:check
npm run notices:check
npm run docs:screenshots
```

Engine ada di `src/engine`, controller dan preview di `src/server`, generator di
`src/templates`, UI di `studio/src`, dan contoh lokal di `fixtures/demo`. Baca
[panduan pengujian](docs/TESTING.md), [matriks kompatibilitas](COMPATIBILITY_MATRIX.md)
untuk bukti terkini, dan [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) untuk
tahap sebelumnya.

## Rencana berikutnya

Ini rencana, belum tersedia:

- Satu mesin layout untuk Desain, HTML, dan PDF laporan, dengan baris yang mengikuti isi
  dan font tertanam.
- Edit teks di canvas dan Command/Ctrl+S di editor React.
- Preview lewat dev server project, termasuk Tailwind, dengan persetujuan terpisah.
- Edit class Tailwind, skema component library yang lebih luas, dan visual regression.
- Membuat laporan dari command line.

Fase dan syarat selesainya ada di [roadmap](docs/ROADMAP.md).

## Inspirasi & kredit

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

### Panduan workspace

Baca [panduan Indonesia](docs/USER_GUIDE_ID.md) atau [English guide](docs/USER_GUIDE_EN.md) untuk alur bergambar edit React, desain laporan, palette, data, penyimpanan, dan troubleshooting. Report Studio mendukung laporan native serta edit `.yrf` eksperimental secara in-place; baca [batasan format](KNOWN_LIMITATIONS.md) sebelum menggunakan hasil vendor.
