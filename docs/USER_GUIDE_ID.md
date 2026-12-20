# React UI/UX Tool — Panduan Pengguna

Versi 0.1.0 · edisi pengujian lokal · [English](USER_GUIDE_EN.md) · [README Indonesia](../README.id.md) · [GitHub](https://github.com/RaditteAnggoro/react-uiux-tool)

Panduan ini menjelaskan alur kerja yang tersedia. Fitur yang ditandai belum tersedia
bukan janji bahwa semua aplikasi React dapat diedit dengan aman.

![Home dari aplikasi yang berjalan](screenshots/home.png)

## Peta panduan

Halaman ini adalah panduan utama untuk instalasi, membaca hasil pemeriksaan project,
mengedit tampilan, bekerja dengan aman, mengatasi masalah, dan meninjau perubahan
melalui Git. Tombol **?** di aplikasi membuka tur interaktif dengan alur yang sama.

- [Install dan jalankan](#1-install-menjalankan-dan-menghentikan)
- [Kenali layar](#2-pertama-kali-membuka-dan-mengenal-layar)
- [Buka dan periksa project](#5-membuka-project-existing-dan-membaca-analisis)
- [Pilih dan edit tampilan](#6-memilih-element-mode-dan-source)
- [Tambah, salin, pindahkan, sejajarkan, dan hapus](#9-struktur-tetap-dan-alternatif-keyboard)
- [Batalkan dan review dengan Git](#10-simpan-review-git-dan-batalkan-perubahan)
- [Atasi masalah dengan aman](#12-troubleshooting-dan-privasi)
- [Membuat dan mengubah laporan](#14-report-studio-membuat-dan-mengubah-laporan)
- [Latihan drag and drop laporan](#menambah-memindahkan-dan-mengubah-ukuran)
- [Data, parameter, pengulangan, dan total](#data-parameter-pengulangan-dan-total)

## 1. Install, menjalankan, dan menghentikan

Gunakan Node.js 24, terminal, dan browser desktop. Minimum package adalah 22.12.0;
CI berjalan di Linux, Windows, dan macOS dengan Chromium. ChromeOS Linux bersifat
eksperimental. Tidak perlu akun cloud, Docker, Electron, database, atau API berbayar.

```bash
# Dari folder repository react-uiux-tool
npm install
npm run build
npm start
```

Buka alamat `http://127.0.0.1:<port>` di terminal. Tool memilih port loopback yang
tersedia. Untuk development gunakan `npm run dev`. Hentikan lewat **Ctrl+C** pada
terminal; preview yang dikelola Studio ikut dihentikan. Menutup tab browser tidak
menghentikan Node. Di laptop RAM terbatas, cukup satu preview project aktif.

Untuk analisis read-only lewat terminal:

```bash
node dist/cli.js analyze /absolute/path/ke/project --json
node dist/cli.js open /absolute/path/ke/project
node dist/cli.js --help
```

## 2. Pertama kali membuka dan mengenal layar

Buka **Riwayat perubahan** dari header beranda untuk melihat
tanggal, jam, dan isi perubahan yang tercatat. Waktu adalah waktu commit Git kecuali
yang ditandai sebagai waktu persiapan; waktu deploy atau instalasi sebenarnya belum
dicatat. Catatan rilis dikelola di aplikasi.

Pilih **English** atau **Bahasa Indonesia**. Bahasa dapat diganti di header tanpa
restart atau menerjemahkan isi project. Theme light, dark, dan system hanya
memengaruhi Studio, bukan CSS aplikasi target.

| Bagian | Fungsi |
| --- | --- |
| Home | User Guide di depan, Buat Project Baru, Buka Project Existing, recent projects |
| Pemeriksaan Project | Hasil deteksi, cakupan pemeriksaan, kesiapan, status edit, peringatan |
| Rail/panel kiri | Pages, Components, Tree, Files |
| Canvas | Preview nyata yang disetujui, Design/Code, lebar viewport, zoom |
| Inspector | Props, Style, Layout, Events, Data, A11y |
| Panel bawah | Analysis, Problems, Changes, Console |
| Alur source | Draft-first: edit di memori; **Simpan** menulis source dengan cek konflik; **Simpan & Build** menjalankan build; **Changes** menampilkan objek yang berubah; review Git sebelum push |

Saat menutup tab, pilihan **Simpan draft berkas** dan **Buang draft berkas**
berlaku pada berkas sumber yang tercantum di dialog. Tab yang memakai berkas
itu berbagi draft. Pilih **Tutup tab, pertahankan draft** untuk menyimpan
perubahan di daftar **Changes**.

Panel separator dapat di-drag atau diubah memakai tombol panah saat fokus. Ukuran
layar kecil tetap berguna untuk inspeksi, tetapi editor ini ditujukan untuk desktop.
Tombol **?** membuka panduan lokal serta informasi About/version.
Kartu Panduan Pengguna tampil sebelum seluruh aksi project agar cara menyimpan,
risiko preview, drag-and-drop, properti, event, dan batasan dapat dibaca lebih dahulu.

![Panduan interaktif di dalam aplikasi](screenshots/user-guide.png)

## 3. Mulai cepat

Pilih **Buka Project yang Sudah Ada** dan tentukan project React tepercaya. Baca
hasil pemeriksaan sebelum menjalankan preview lokal; pemeriksaan awal tidak menjalankan
script project. Di Studio, pilih objek JSX tetap melalui Pages, periksa di Design, lalu gunakan
kontrol Props/Events/Layout yang didukung. Perubahan dikumpulkan di draft
dan masuk ke project saat Anda memilih **Simpan**, jadi gunakan branch atau project latihan saat belajar dan review melalui Git sebelum push.

```mermaid
flowchart LR
  A[Buka project tepercaya] --> B[Baca hasil pemeriksaan]
  B --> C{Jalankan preview?}
  C -- Start local preview (satu klik) --> E[Preview Design]
  E --> D[Buka maksimal tiga tab halaman]
  D --> F[Pilih objek atau group logis]
  F --> G[Ubah properti, event, posisi, atau struktur ke draft]
  G --> H[Simpan atau Simpan & Build]
  H --> I[Undo/Redo bila perlu]
  H --> J[Review dan test dengan Git]
```

```mermaid
flowchart TB
  UI[Studio di browser] <-- sesi localhost terlindungi --> Controller[Pengelola lokal di 127.0.0.1]
  Controller --> Analyzer[Pemeriksa JSX dan TSX]
  Controller --> Patch[Perubahan source dengan pemeriksaan konflik]
  Controller --> Preview[Preview Vite yang disetujui]
  Analyzer --> Project[Project React pilihan]
  Patch --> Project
  Preview --> Project
```

## 4. Membuat project baru

1. Pilih **Buat Project Baru**.
2. Masukkan absolute path folder induk atau gunakan **Browse**. Folder harus sudah
   ada dan writable. Picker bekerja melalui OS bridge, bukan akses filesystem bebas
   dari halaman browser.
3. Isi nama folder dan periksa full target path. Spasi/Unicode didukung; path
   separator, nama device yang reserved, dan karakter tidak aman ditolak.
4. Pilih **Vite React** atau **Next.js App Router**, lalu pilih Blank, Business Dashboard,
   Data Entry/Form, atau Operations Console.
5. Pilih plain CSS, CSS Modules, atau Tailwind v4. Starter Tailwind menyertakan
   konfigurasi dan dependency yang sesuai dengan framework.
6. Review file, dependency, dan command, lalu pilih **Buat file saja**.

Creation tidak menjalankan `npm install`, lifecycle script, atau dev command. Ketika
siap, buka terminal di folder hasil dan jalankan:

```bash
npm install
npm run dev
# Untuk verifikasi build:
npm run build
```

Target berupa folder nonempty, file, atau symlink ditolak. Bila gagal, pilih folder
kosong yang benar; jangan menghapus source berguna hanya agar wizard bisa lanjut.

![Wizard Buat Project Baru](screenshots/new-project.png)

## 5. Membuka project existing dan membaca analisis

Pilih **Buka Project yang Sudah Ada**, lalu folder root yang berisi `package.json`.
Untuk monorepo, pilih package aplikasi yang relevan. Analisis pertama tidak
menjalankan script, meng-import config, meng-install dependency, atau menulis file.

Baca framework/router, route/component yang ditemukan, literal props, behavior,
styling, lokasi source, Git state, readiness, warning, dan cakupan file scan/skipped.
Jumlah yang terdeteksi adalah bukti analisis, bukan kepastian seluruh dampak program.
Pilih **Inspect Only** untuk lanjut tanpa eksekusi atau setujui **Start Preview**.

| Status | Artinya |
| --- | --- |
| Editable | Operasi ini memiliki representasi source yang didukung |
| Limited | Sebagian operasi/properties bisa diedit, lainnya tetap milik source |
| Read-only | Bisa diinspeksi, tetapi rewrite aman belum tersedia |
| Unresolved | Kepemilikan/lokasi source belum cukup pasti |
| Error | Parsing/analisis gagal; baca penyebab yang ditampilkan |

Preview Design mendukung Vite/React dengan `index.html` konvensional. Mesin preview
Vite berjalan di memori dan tidak menjalankan script/config target. Custom plugin, SSR,
environment injection, atau alias dinamis mungkin belum tereproduksi. Memilih baris
component membuka tampilan Design terpisah; provider context lokal yang digunakan
langsung oleh hook dicari otomatis ketika hubungannya jelas. Setup provider bertingkat,
dinamis, router, atau auth memiliki cakupan terbatas.
Untuk Next App/Pages, pilih **Mulai runtime Next.js** setelah dependensi proyek
terinstal. Runtime loopback membaca source yang tersimpan. Masukkan path konkret
seperti `/products/DEMO-01` untuk membuka rute dinamis. **Lihat source rute** membuka
isi file saat runtime tetap berjalan. Seleksi visual dan overlay draft tersedia di editor Vite. Lihat [kompatibilitas](../COMPATIBILITY_MATRIX.md).

![Analisis project read-only sebelum menjalankan preview](screenshots/analysis.png)

## 6. Memilih element, mode, dan source

Dalam **Design**, arahkan mouse untuk melihat garis putus-putus. Setelah diklik,
objek aktif memiliki garis ungu tebal 3 px, warna latar tipis, bayangan, dan label
**DIPILIH**. Pilihan tambahan dengan Ctrl/Command+klik memakai garis putus-putus.
Inspector dan tree menunjukkan file/baris. Anda juga bisa memilih dari tree kiri.
Klik baris component untuk mengganti canvas dari app entry ke desain component itu,
sehingga screen berbasis menu dapat diperiksa tanpa login. Gunakan **App preview**
untuk kembali ke entry normal. Element dengan mapping belum jelas tidak dipaksa
menjadi editable.

Di Isolated Design, buka **Board komponen**, pilih preset Storybook literal atau
isi JSON props, lalu pilih **Terapkan props**. Beri nama dan simpan board untuk
dipakai lagi pada sesi tab browser, atau pindahkan preset dengan **Impor board**
dan **Ekspor board**. Gunakan **Props terdeklarasi** untuk teks, angka, boolean, dan pilihan.
**Pakai default** menghapus nilai itu dari preset. Gunakan **Provider preview** untuk memilih hingga empat provider
lokal yang diekspor dan menerima children tanpa prop wajib lain. Tambahkan dari
provider terluar ke terdalam. Untuk mengubah token CSS, buka **Style → Design token global**, pilih deklarasi `:root` yang unik,
lalu tinjau diff sebelum menerapkan. Dari mode Code,
**Buka source tersimpan di
VS Code** menuju file dan baris yang ditampilkan.

Design mencegat event aplikasi; interaksi runtime terbatas pada preview terkontrol.
Isolated Design mengarahkan request service fetch/XMLHttpRequest ke jawaban lokal kosong
agar screen menu dapat dibuka tanpa backend perusahaan. WebSocket/EventSource serta efek
saat halaman dibuka tetap dapat berjalan. Gunakan environment development yang dipercaya.

**Code** menampilkan source tanpa menjalankannya; untuk `.yrf` tersedia **Edit source**. Di Props, klik lokasi source untuk membuka file pada Code.
File tetap dapat diedit normal melalui VS Code. Setelah ada
external edit, lakukan re-analysis. Patch lama tidak boleh menimpa source yang baru.

![Seleksi Canvas dan Inspector dengan lokasi source](screenshots/canvas-inspector.png)

![Daftar component reusable dan elemen dasar visual](screenshots/component-palette.png)

![Penjelasan source yang read-only](screenshots/unsupported-id.png)

## 7. Halaman, tab, dan multi-selection

- **Start local preview** adalah satu-satunya klik persetujuan. Tidak ada dialog
  persetujuan kedua; pindah tab atau mengedit draft tidak meminta ulang.
- Route dibuka sebagai tab halaman, maksimal **tiga**. Route yang sudah terbuka
  mengaktifkan tab-nya; route keempat mengevict tab bersih atau meminta menutup tab
  dirty. Titik menandai draft belum disimpan. Menutup tab dirty menawarkan
  **Simpan & tutup / Buang & tutup / Tetap**.
- Klik label, input, atau ikon di dalam kontrol compound seperti `Form.Field` memilih
  logical owner, bukan hanya input dalam. Inspector menampilkan path source-nya.
- **Desktop** dirender pada lebar 1280 px lalu diskalakan agar pas; klik persentase zoom
  untuk memaskan lagi. **Lebar panel** memakai ruang yang ada. **Shift+click** juga menambah objek.
- **⌘+click** di macOS atau **Ctrl+click** di Windows/Linux menambah/menghapus objek
  logis dari seleksi. Satu drag atau nudge keyboard untuk multi-selection dicatat sebagai
  satu langkah draft. Align dinonaktifkan bila geometri tidak bisa diukur.
- Komponen date/range adalah satu unit logis: klik input, teks, atau tombol kalender
  memilih owner, bukan kontrol dalam yang terlepas.
- Drag seleksi memperbarui kanvas langsung dan **tidak** me-reload preview; daftar Changes
  mencatat objek yang dipindah. Edit struktural (insert/remove/teks) tetap menyinkronkan
  preview.
- Beralih ke **Code** saat objek terpilih membuka file objek itu dan menggulir ke barisnya.
  **Console** menyimpan warning/error, termasuk error yang tampil sebagai popup.

![Seleksi kanvas dan inspector berbasis source](screenshots/canvas-inspector.png)

![Palette komponen dan primitif visual](screenshots/component-palette.png)

## 8. Props, style, events, data, dan cakupan perubahan

**Props:** literal string/number/boolean dan literal child text yang didukung dapat
diubah. Untuk component project yang resolved, inspector membaca deklarasi
prop TypeScript dan default destructuring JavaScript. Literal union menjadi pilihan,
dan prop literal opsional yang belum ada dapat ditambahkan ke pemakaian JSX.
Expression seperti `{customer.name}`, spread, dan controlled binding tetap dimiliki
source. Control yang terlihat tetap harus lolos validasi engine.
Elemen teks HTML kosong yang didukung, seperti paragraph, dapat diberi teks pertama
melalui **Text content**; expression dan container lain tetap perlu ditinjau di source.

**Style/Layout:** lihat bukti asal inline declaration, class, CSS variable, atau
stylesheet reference. Hanya source yang jelas dapat diedit. Class declaration
berbeda dari computed cascade browser; resolusi seluruh cascade
belum tersedia. Token unik di `:root` teratas dapat diubah lewat **Design token global**
setelah diff-nya direview. Inline style edit memang perubahan inline, bukan klaim
mengedit aturan global. Tailwind standalone build/dev didukung starter, tetapi
adapter preview internal tidak memuat plugin Tailwind project.
Di **Asal style**, pilih **Edit style inline ini** untuk memuat property inline dan
nilainya ke editor. Ubah nilainya lalu simpan; asal class dan stylesheet perlu
diedit melalui file source masing-masing.

**Events/Data/A11y:** callback prop yang dideklarasikan (atau event React native yang
didukung) dapat ditambah/diganti dengan function yang sudah ditemukan pada owner.
Function wajib sudah callable dalam scope source tersebut. Tool tidak otomatis
membuat logic handler baru, imperative method component, backend action, hook logic,
data runtime, atau permission rules.
Untuk melepas binding bernama, pilih event lalu **Remove event binding** dan
konfirmasi. Binding dihapus, tetapi function tetap ada. Expression inline tetap
dikelola di source dan tidak diubah lewat kontrol ini.

Mesin menentukan dan memeriksa cakupan perubahan sebelum menyimpan:

| Cakupan | Batas |
| --- | --- |
| This instance only | Pemakaian JSX terpilih pada source file sebenarnya |
| Shared implementation | Perubahan definition bersama |
| Global token | Perubahan terpisah yang direview untuk satu deklarasi unik di `:root` teratas |

Periksa usage yang ditemukan dan catatan cakupan scan. Mengedit DOM internal suatu
component bisa memengaruhi semua pemakainya; baca owner terlebih dahulu.
Scope instance tidak boleh diam-diam diperluas menjadi perubahan token global.

## 9. Struktur tetap dan alternatif keyboard

Rail kiri memiliki dua workspace yang sengaja dipisahkan:

- **Pages** berisi Tree source yang dibuka sesuai kebutuhan dan daftar Files. Buka
  folder, file, dan component React, lalu pilih container JSX tetap sebagai tempat penambahan.
- **Components** hanya berisi component visual reusable, elemen dasar dengan ikon,
  dan kartu **Tempat penambahan terpilih**. Menu bisnis di folder `views`, `pages`,
  `screens`, dan `routes` tetap berada di Pages. Provider, context, hook, service,
  store, dan utility tidak ditampilkan sebagai component visual. Folder reusable
  seperti `components`, `ui`, `shared`, `common`, `controls`, `widgets`, dan
  design-system lebih diutamakan. Tree source tidak diulang di sini.

Pilih container di Pages, buka Components, lalu drag item ke kartu tempat penambahan
atau langsung ke area Design.
Component project langsung menambahkan JSX dan relative import. Default export pola
`memo(forwardRef(...))` dikenali. Component baru dipilih otomatis agar prop dan
callback event dapat diatur. Klik item menjadi alternatif keyboard.

Kartu elemen dasar memakai ikon dan nama yang mudah dikenali seperti **Container**,
**Button**, **Paragraph**, **Heading**, **Section**, dan **Text input**. Pengguna tidak
perlu mengingat tag HTML. Ikon component project juga membedakan tanggal, combo,
form, tabel, input, file, alert, dan layout yang umum.

Pilih subtree JSX yang sudah ada lalu gunakan **Duplikasi component terpilih**. Pilih
property literal `id`, `name`, `fromName`, `toName`, atau `*Id` di dalam subtree dan
isi nilai baru. Salinan dibuat di samping original dengan identity tersebut diganti.

Penambahan elemen dasar juga dapat memakai nilai tetap yang diperiksa dan event aman yang
mereferensikan function dalam scope. Aksi yang didukung masuk ke draft.
Drag objek yang dipilih untuk memindahkannya. Tombol panah bergerak 1 px dan
Ctrl/Command+panah bergerak 8 px. Ctrl/Command+klik memilih beberapa objek; drag salah
satu objek untuk memindahkan kelompok. Layout menyediakan tombol ikon **Rata kiri**,
**Rata kanan**, **Rata atas**, dan **Rata bawah**. Gunakan **Hapus objek terpilih**,
Delete, atau Backspace untuk menghapus objek tetap yang didukung. Command/Ctrl+Z
mengembalikan perubahan terakhir. **Move Up** dan **Move Down** mengubah urutan
source. Tool tidak membuat logic handler baru.

Repeated/conditional nodes, slot ambigu, nesting invalid, dan dynamic container
diblokir. Component private/unresolved dan required props tidak ditebak. Baca alasan
locked lalu edit source jika operasi belum didukung.

## 10. Simpan, review Git, dan batalkan perubahan

Aksi visual yang didukung dikumpulkan di draft; **Simpan** menulisnya ke source.
Pengecualiannya token CSS, yang ditulis saat Anda menerapkan review-nya. Sebelum write,
engine memeriksa ulang path, hash hasil analisis, operasi, nesting, export, dan syntax.
Jika VS Code/proses lain telah mengubah file, write ditolak. Lakukan re-analysis lalu
coba lagi.

**Batalkan** (**Command/Ctrl+Z**) dan **Ulangi** (**Command/Ctrl+Shift+Z** atau
**Command/Ctrl+Y**) menelusuri langkah draft sampai kamu menyimpan atau membuangnya.
Setelah Simpan, Batalkan dapat memulihkan penyimpanan yang hanya mengubah satu file,
selama isi file itu masih sama. Lint, commit, dan push tidak dijalankan otomatis; build
hanya berjalan lewat **Simpan & Build**. Review file melalui workflow Git project
dan jalankan pemeriksaan project sebelum push.

## 11. Shortcut dan aksesibilitas

- **Esc:** clear selection atau tutup dialog aktif.
- **Command/Ctrl+Z:** batalkan. **Command/Ctrl+Shift+Z** atau **Command/Ctrl+Y:** ulangi.
- **Delete/Backspace:** hapus objek tetap terpilih yang didukung; Batalkan memulihkannya.
- **Tombol panah:** pindahkan satu atau beberapa objek terpilih sejauh 1 px.
- **Command/Ctrl+panah:** pindahkan satu atau beberapa objek terpilih sejauh 8 px.
- **Command/Ctrl+klik** atau **Shift+klik:** tambah atau kurangi objek dari pilihan bersama.
- **Tab/Shift+Tab:** berpindah control/dialog.
- Fokus panel separator lalu gunakan tombol panah untuk resize.
- Gunakan tombol Move/Insert sebagai alternatif drag-and-drop.

Cmd/Ctrl+S, simpan otomatis, dan command palette belum tersedia di editor React. Undo bawaan
browser pada text input tetap bekerja saat mengetik di dalam field.

![Theme dark Studio](screenshots/dark.png)

## 12. Troubleshooting dan privasi

| Masalah | Langkah berikutnya |
| --- | --- |
| Picker tidak tersedia | Paste absolute path; picker Linux memerlukan `zenity` |
| Project tidak dikenali | Pilih package aplikasi yang berisi `package.json` |
| Warning source non-UTF-8 | File yang disebutkan dilewati dengan aman; konversi secara eksplisit memakai editor yang memahami encoding jika file harus diperiksa atau diedit |
| Preview kosong/gagal | Cek entry/dependency, Problems/Console, provider, dan batas adapter |
| Element locked | Baca alasan source/editability; pakai Code atau VS Code |
| Klik terlihat tidak memilih apa pun | Pastikan mode Design dan cari garis ungu tebal serta label DIPILIH; hover hanya memakai garis putus-putus |
| Objek baru ingin dihapus | Pilih objek, buka Layout, lalu gunakan Hapus objek terpilih atau Delete/Backspace |
| Command/Ctrl+Z tidak bekerja | Selesaikan edit field aktif; setelah Simpan, hanya penyimpanan satu file yang bisa dibatalkan dan perubahan file dari luar akan memblokirnya |
| Menu bisnis muncul di Components | Periksa ulang project setelah update; views/pages/screens/routes berada di Pages, sedangkan Components hanya untuk component visual reusable |
| Edit langsung ditolak | Re-analyze; periksa scope, tipe, hash, export, dan nesting |
| Aplikasi memanggil backend | Stop preview dan gunakan fixture/environment test |
| Board membutuhkan provider | Pilih provider lokal yang kompatibel melalui **Provider preview** |
| RAM tinggi | Pilih package lebih kecil dan stop dev server yang tidak dipakai |

Service berjalan lokal tanpa telemetry. Recent metadata hanya berisi path/nama/waktu,
bukan upload cache source. Jaga `.env`, session token, key, dan data pribadi agar
tidak masuk log/screenshot. Baca [SECURITY.md](../SECURITY.md).

Visual regression belum tersedia. Tanpa screenshot comparison, statusnya **NOT RUN**,
bukan lulus otomatis. Screenshot dokumentasi repository berasal dari fixture yang
berjalan, bukan mockup untuk membuktikan fitur yang belum ada.

## 13. FAQ dan glosarium

**Semua aplikasi React bisa diedit?** Tidak. Cakupan analisis berbeda dari preview,
dan setiap operasi divalidasi. **Menggantikan VS Code?** Tidak. Source asli tetap
menjadi sumber kebenaran. **Wajib Storybook?** Tidak. **Bisa mengedit backend atau
push GitHub?** Tidak; publikasi GitHub tetap langkah terpisah oleh pemilik.

**Siapa pembuatnya dan dari mana inspirasinya?** React UI/UX Tool adalah karya
independen RA dengan lisensi MIT. Jendela Tentang menyediakan tautan ke
[lisensi project](../LICENSE), [daftar lengkap lisensi package](../THIRD_PARTY_NOTICES.md),
dan [catatan inspirasi](../INSPIRATION.md). Inspirasi diberi kredit tanpa mengklaim
sponsor, afiliasi, dukungan resmi, atau penyalinan source.

- **Board:** scenario component lokal yang terisolasi.
- **Canvas:** area preview berjalan.
- **Inspector:** kontrol dan informasi untuk source terpilih.
- **Props:** input component.
- **Lokasi source:** hubungan element yang tampil dengan file dan bagian JSX asalnya.
- **Asal style:** informasi tempat aturan style ditulis.
- **Diff:** perubahan source sebelum/sesudah.
- **Cakupan:** perubahan untuk satu pemakaian, component bersama, atau token global.
- **Pemeriksaan source:** membaca source tanpa menjalankan project.

Baca [batasan](../KNOWN_LIMITATIONS.md), [status implementasi](../IMPLEMENTATION_STATUS.md),
[pemberitahuan project](../NOTICE.md), dan [English guide](USER_GUIDE_EN.md) untuk
konteks tambahan.

## 14. Report Studio: membuat dan mengubah laporan

Bayangkan Report Studio seperti meja kerja untuk menyusun halaman. **Folder** adalah tempat menyimpan; **template** adalah contoh awal; **canvas** adalah kertas tempat kamu menyusun objek.

![Alur sederhana membuat laporan](screenshots/report-workflow-id.svg)

### Mulai dari Home atau dari project

1. Dari Home pilih **Report Studio**.
2. Pilih **Create new report**, lalu **Choose report folder** untuk mengubah folder tujuan. Untuk membuka laporan yang sudah ada, pilih **Open existing report** agar dialog folder terbuka. Path lengkap juga bisa dimasukkan di **Folder laporan** lalu diterapkan lewat **Pakai folder**.
3. Pilih template dan **Create report**, atau pilih laporan yang ada dari daftar. Kembali ke project melalui tombol kembali jika masuk dari project.

Membuka project tidak berarti seluruh jenis laporan dapat diedit. `.report.json` adalah sumber laporan native; file ekspor seperti PDF bukan otomatis file desain yang dapat dibuka kembali untuk diedit.

### Kenali meja kerja

| Bagian | Gunanya |
| --- | --- |
| Kiri: template, file, struktur, sample data | Pilih laporan, band, objek, dan data contoh. |
| Tengah: canvas | Lihat halaman, pilih objek, lalu tarik untuk memindahkan atau tarik handle di tepi untuk mengubah ukuran. |
| Kanan: properties | Ubah isi, posisi, ukuran, warna, font, dan properti lain sesuai jenis objek. |
| Atas: Design, Code, Preview | Susun tampilan, lihat/edit JSON native, atau lihat hasil dengan data contoh. |

Untuk menambah objek native, klik tombol objek atau tarik dari palette ke band yang sesuai. Klik objek untuk memilihnya. Tarik handle pada tepi/sudut untuk mengubah ukuran; gunakan kolom ukuran bila butuh angka tepat. Gunakan Undo jika salah. Snap membantu merapikan posisi; matikan bila tidak diperlukan. Tidak semua objek atau format mendukung semua operasi.

### Data contoh dan pengulangan

1. Isi **Sample data** dengan JSON objek, atau gunakan **Import data (CSV/JSON)**. Pilih tabel yang terikat ke dataset tujuan sebelum impor; data lain yang sudah ada tetap dipertahankan.
2. Periksa nama dataset, kolom dan baris contoh. Contoh: dataset `lines` dapat berisi baris barang dengan kolom `description` dan `amount`.
3. Bind tabel atau field ke dataset/kolom yang sesuai, lalu pilih **Preview**. Band detail/tabel dapat mengulang baris pada fitur yang didukung; pastikan jumlah baris dan total benar.
4. Jika JSON salah, perbaiki error sebelum preview atau ekspor. Gunakan data sintetis untuk mencoba fitur, bukan data pelanggan sebenarnya.

Aktifkan **Tinjau dan petakan kolom CSV atau TSV**, atau pilih **Impor XLSX**.
Pilih lembar kerja jika tersedia, periksa preview, lalu sesuaikan nama kolom
dengan field tujuan. Klik **Terapkan impor** untuk mengganti data contoh dataset itu.
Gunakan **Aturan field dataset** untuk menentukan tipe dan field wajib. Impor yang
gagal validasi mempertahankan data contoh sebelumnya.
Pada **Sisipkan bagian**, impor halaman PDF sebagai gambar atau gunakan opsi
teks PDF eksperimental untuk mengedit teks kiri-ke-kanan, termasuk yang berotasi. Gunakan **Subreport tertaut**
dengan path relatif untuk membaca versi terbaru dari folder laporan asal.
**Parameter laporan tertaut** menetapkan nilai literal khusus untuk tautan itu. Pilih
**Tambah barcode** untuk Code 128 atau QR Code.
Pilih objek agar bisa mengunci isi dan gaya di Design atau menyembunyikannya di
Preview dan ekspor.

### Simpan, lihat Code, dan ekspor

- **Save** menyimpan sumber `.report.json`; jika ada perubahan di tab Code yang belum diterapkan, pilih Apply atau buang perubahan dulu. Saat berpindah laporan, baca pilihan Save / Discard / Cancel.
- **Preview** menunjukkan hasil renderer native dengan data contoh. **Export** membuat dokumen PDF, HTML, CSV, XLSX, atau DOCX; baca warning sebelum menggunakan hasilnya.
- CSV berisi data tabel. XLSX membuat satu worksheet per tabel. PDF menggambar chart dan crosstab sesuai ruang yang tersedia. PDF memberi peringatan jika karakter perlu diganti dengan `?` atau konten berpotensi terpotong.
- Ekspor bukan bukti kesamaan cetak antarformat. Review sumber dan uji hasil dengan data serta aplikasi tujuan sebelum dipakai untuk keputusan bisnis.

### Membuka `.yrf` yang sudah ada

1. Pilih **YRF (.yrf)** dan pilih folder, lalu pilih file dari daftar; path manual tersedia sebagai cadangan.
2. **Design (approximate)** menampilkan struktur dan posisi perkiraan. Pilih objek untuk memeriksa properti. Di **Code**, pilih **Edit source** untuk mengubah draft dan **Simpan** untuk memvalidasi dan menulisnya ke file asli. Script vendor tetap tidak aktif saat inspeksi.
3. Edit report lalu pilih **Simpan** untuk memperbarui file asli setelah pemeriksaan hash. Pembuatan `.yrf` baru meminta persetujuan bahwa hasilnya eksperimental.

Saat objek ditambah atau dihapus, **Simpan** membandingkan daftar objek band
sebelum dan sesudah perubahan draft. Hasil renderer vendor belum terverifikasi.
4. Unit, tampilan cetak, dan file yang dibuat/diubah belum divalidasi oleh renderer vendor. Cek salinan dalam WaiReport dengan data uji dan bandingkan total, barcode, halaman, dan cetakan sebelum digunakan.

Jika folder tidak muncul, pilih kembali folder yang benar; jika file berubah di luar aplikasi, buka ulang sebelum menyimpan. Jangan menganggap hasil preview sebagai bukti bahwa fungsi atau angka bisnis sudah benar.

### Latihan lengkap: buat invoice percobaan

Gunakan data rekaan saat belajar. Istilah pada tombol mengikuti bahasa aplikasi;
panduan ini juga menyertakan nama English agar mudah dicari.

1. Di Home pilih **Report Studio**, lalu **Create new report**. Gunakan **Pilih folder
   laporan / Choose report folder** untuk memilih folder latihan. Jika picker OS gagal, isi path di **Folder laporan** dan
   tekan **Pakai folder / Use folder**. Pastikan path yang tampil benar.
2. Di **Template**, pilih **Invoice / factur**. Pilih **Style family**, misalnya
   Corporate Navy, isi **Nama file / File name**, lalu tekan **Buat laporan / Create report**.
   Perubahan desain disimpan sebagai `.report.json` di folder laporan.
3. Lihat **Struktur / Structure** di kiri. Setiap *band* adalah bagian halaman,
   misalnya header, detail, atau footer; nama objek ada di bawah band-nya. Klik nama
   objek untuk menemukannya di canvas. Klik area kertas kosong untuk kembali ke
   pengaturan halaman di panel kanan.
4. Ubah judul laporan pada kotak di bagian atas. Perhatikan status **Perubahan belum
   disimpan / Unsaved changes**. Tekan **Save** setelah selesai.

### Mengatur kertas dan posisi objek

Saat tidak ada objek dipilih, panel kanan menampilkan **Page / Halaman**:

| Kontrol | Contoh dan hasil |
| --- | --- |
| Page size | Pilih A4, A5, Letter, atau Legal; A4 berukuran 210 × 297 mm. |
| Orientation | Portrait untuk tegak; Landscape untuk mendatar. |
| Margins: top, right, bottom, left | Jarak isi dari tepi kertas dalam mm. Coba isi `10` pada setiap sisi. |
| Zoom | Geser slider di atas canvas untuk memperbesar tampilan; ini bukan ukuran cetak. |
| Snap 1 mm | Membulatkan gerakan dan resize ke kisi 1 mm; tahan Alt saat menarik untuk melewati snap sementara. |

Objek menggunakan **X** (jarak dari kiri), **Y** (jarak dari atas band), **W**
(lebar), dan **H** (tinggi). Angka-angka ini dalam mm pada laporan native. Untuk
latihan, pilih judul lalu masukkan `X = 10`, `Y = 2`, `W = 80`, `H = 10`.
Pastikan tinggi cukup untuk font, dan perhatikan warning jika isi melewati kotak.
Klik area kosong jika ingin kembali mengatur kertas.

### Menambah, memindahkan, dan mengubah ukuran

1. Di panel kiri, temukan **Struktur / Structure** lalu pilih band tujuan.
2. Untuk drag and drop, tekan dan tahan **Add text / Tambah teks**, tarik ke dalam
   band di kertas, lalu lepaskan. Objek baru muncul dan dipilih. Cara lain: klik
   tombol tersebut untuk menambah objek di band yang dipilih.
3. Pilih objek pada canvas atau namanya di Structure. Tarik bagian tengah objek
   untuk memindahkannya. Untuk resize, tarik kotak kecil pada sisi atau sudut
   objek; periksa nilai X/Y/W/H di kanan agar hasilnya tepat.
4. Coba juga **Add box**, **Add line**, dan **Add image**. Duplikasi objek terpilih
   dengan tombol duplikasi bila tersedia atau `Cmd+D` di Mac / `Ctrl+D` di Windows.
   Hapus lewat **Remove element**. Gunakan Undo bila salah.
5. Untuk teks, ubah **Content / Isi** di kanan; teks juga dapat diedit langsung
   dengan double-click. Atur ukuran kotaknya jika teks terpotong.

Contoh: tarik **Add text** ke band header, isi `INVOICE LATIHAN`, set W `80`, H
`10`, ukuran font `16`, dan warna biru. Simpan, lalu buka Preview untuk memeriksa
apakah tulisan terbaca dan berada di tempat yang benar. Gerakan di editor berlaku
untuk laporan native; inspector `.yrf` memiliki kemampuan berbeda di bawah.

| Shortcut saat canvas aktif | Fungsi |
| --- | --- |
| Tombol panah | Pindahkan objek terpilih 1 mm; tambahkan Shift untuk 5 mm. |
| Alt + panah | Ubah lebar/tinggi; tambahkan Shift untuk langkah 5 mm. |
| Delete / Backspace | Hapus objek terpilih. |
| Cmd/Ctrl + Z; Cmd/Ctrl + Shift + Z atau Y | Undo; Redo. |
| Cmd/Ctrl + D; Cmd/Ctrl + S | Duplikasi; simpan. |
| Cmd/Ctrl + E | Mulai edit objek yang mendukung edit teks. |

### Mengisi nilai dan tampilan objek

Pilih objek terlebih dahulu. Kontrol tertentu hanya muncul untuk tipe yang sesuai.

| Properti | Cara mencoba |
| --- | --- |
| Content / Label | Masukkan teks tetap, misalnya `Nama pelanggan`. Label dan Content tersedia bila objek memilikinya. |
| X, Y, W, H | Masukkan posisi dan ukuran secara presisi; cek kembali setelah mengubah margin. |
| Font size, Font family, Font weight, Italic | Misalnya ukuran `12`, family `Arial`, weight `700` untuk tebal, lalu centang Italic bila perlu. Hasil font dapat berbeda pada ekspor. |
| Color, Background, Align | Pilih warna teks/latar, lalu Left, Center, atau Right. Tidak semua renderer mendukung seluruh styling dengan hasil sama. |
| Binding path | Pada objek `field`, isi lokasi data seperti `invoice.customerName`; ini membaca data, bukan teks tetap. |
| Expression | Pada `field`, contoh yang disediakan editor adalah `SUM(group.principal)` untuk konteks grup yang sesuai. Cek hasil terhadap perhitungan manual. |
| Dataset | Pada objek `table` dengan dataset yang tersedia, pilih dataset untuk baris tabel. Kolom tetap bergantung pada definisi tabel/template. |
| Choose image, Alt text, Image fit | Pada objek gambar, pilih PNG/JPEG/WebP maksimal 2 MiB; isi deskripsi; `contain` menjaga gambar utuh, `cover` mengisi kotak dan dapat memotong tepi. |

Untuk logo, klik **Add image**, pilih objek gambar, tekan **Choose image**, lalu
pilih file lokal. Tarik gambar atau handle resize, atur W/H, fit, background dan
border, lalu lihat Preview. PDF mendukung JPEG dan PNG 8-bit non-interlaced; WebP
atau format yang tidak didukung menghasilkan warning PDF. XLSX/DOCX tidak mengekspor
gambar. Gambar disimpan di source; jangan masukkan gambar rahasia ke dokumen yang dibagikan.

### Data, parameter, pengulangan, dan total

**Data contoh** adalah nilai untuk mencoba laporan; data ini bukan koneksi otomatis
ke database produksi. Pada contoh berikut `invoice` adalah satu objek, sedangkan
`lines` adalah daftar dua baris. Di panel kiri **Sample data / Data contoh**,
ganti isinya dengan JSON berikut:

```json
{
  "invoice": {"number": "INV-001", "customerName": "Toko Contoh", "total": 30000},
  "lines": [
    {"description": "Buku", "quantity": 2, "unitPrice": 10000, "amount": 20000},
    {"description": "Pensil", "quantity": 1, "unitPrice": 10000, "amount": 10000}
  ]
}
```

1. Dalam template invoice, pilih field pelanggan dari Structure/canvas dan periksa
   **Binding path** `invoice.customerName`. Preview seharusnya membaca `Toko Contoh`.
2. Pilih tabel dan pastikan **Dataset** adalah `lines`. **Preview** lalu periksa
   apakah dua baris Buku dan Pensil muncul pada kolom yang cocok. Jika tidak,
   periksa dataset, definisi kolom dan warning; jangan menganggap semua template
   otomatis mempunyai kolom yang sama.
3. Untuk mencoba total, pilih field yang memang mendukung Expression dan gunakan
   ekspresi yang sesuai dengan grup dan kolom template. Misalnya
   `SUM(group.principal)` hanya relevan bila grup memiliki kolom `principal`; jangan
   memakainya untuk kolom `amount` tanpa memeriksa struktur. Bandingkan total dengan
   hitungan sendiri. Invoice contoh di atas berjumlah 30.000.
4. Alternatif input: pilih tabel tujuan lalu **Import data (CSV/JSON)**. CSV harus
   punya header kolom; file JSON bisa berupa array baris atau objek dataset. Impor
   menggabungkan dataset lain yang sudah ada, tetapi mengganti dataset tujuan yang
   bernama sama. Batas file impor 2 MiB. Perbaiki JSON sebelum Preview/Export.

Jika yang kamu maksud **parameter laporan** adalah tanggal, nomor kontrak, atau
nama pelanggan, masukkan nilai contoh di Sample data dan hubungkan field dengan
Binding path yang sesuai. Saat ini tidak ada formulir parameter runtime terpisah,
koneksi database otomatis, atau pembuat query di layar ini. Pengaturan ukuran kertas,
orientasi, dan margin ada di panel Page seperti dijelaskan di atas.

### Code, Preview, ekspor, dan menyimpan

- **Design**: ubah objek secara visual. **Code**: edit draf JSON native lalu tekan
  **Apply JSON**; JSON tidak valid tidak menggantikan desain terakhir yang valid.
  Draf tetap ada saat pindah tab; terapkan draf sebelum Save. Untuk membuangnya, kembali ke Home/project dan pilih Discard changes; ini juga membuang perubahan laporan lain yang belum disimpan.
- **Preview**: perbarui tampilan menggunakan data contoh. Preview tidak otomatis
  menyimpan sumber. Klik **Refresh preview** setelah memperbarui data.
- **Save** menyimpan sumber native. Jika muncul pilihan **Save and continue / Discard
  changes / Cancel**, pilih simpan dan lanjut, buang perubahan dan lanjut, atau
  tetap di editor. Jika file berubah di luar aplikasi, buka ulang sebelum menyimpan.
- Pilih format lalu tekan **Export**. PDF cocok untuk memeriksa halaman; HTML untuk
  browser; CSV untuk data tabel; XLSX untuk spreadsheet; DOCX untuk dokumen. Hasil
  ekspor adalah output, bukan sumber desain `.report.json`.
- Baca peringatan sebelum mengunduh. PDF dapat memotong konten atau mengganti
  karakter dengan `?`. CSV menghilangkan layout. XLSX membuat satu worksheet per
  tabel dan DOCX memuat judul serta tabel laporan.
  Periksa angka, baris, tampilan, dan hasil cetak sendiri sebelum penggunaan bisnis.
  Kemampuan tiap format tercantum dalam [matriks kompatibilitas](../COMPATIBILITY_MATRIX.md).

### Latihan membuka dan mengubah `.yrf`

Saat file terbuka, objek teks pertama dipilih otomatis. Klik objek lain pada halaman
atau Structure. Ubah **Teks** di kanan, lalu pilih **Simpan**. Double-click
objek teks juga memfokuskan kolom teks. Untuk textbox dengan properti `dataField`,
kolom **Field data** mengubah nama binding yang sudah ada. Garis yang menyimpan
titik ujung dapat dipilih dan dipindahkan. Perubahan
textbox/binding bersifat eksperimental dan perlu diuji di runtime vendor.

Di **Palet** sebelah kiri, klik **Teks**, **Field**, **Kotak**, atau **Garis** untuk
menambah ke band objek terpilih, atau tarik tombol ke band pada halaman. Pilih objek
untuk mengubah teks, posisi, ukuran, binding, dan properti string/angka/boolean yang ada di
panel kanan. Nilai terstruktur dapat diubah melalui **Kode**. Klik **Simpan**
setelah selesai; objek baru dan tampilannya masih perlu diverifikasi di WaiReport.
Untuk menghapus, pilih objek lalu klik **Hapus objek**; perubahan baru ditulis saat
kamu menyimpan laporan.

1. Tekan **YRF (.yrf)**, pilih folder, lalu pilih file dari daftar; atau masukkan
   path file dan tekan **Open .yrf**. **Design (approximate)** memperlihatkan
   perkiraan proporsi, bukan hasil cetak vendor yang pasti.
2. Pilih objek pada Structure atau canvas. Objek yang didukung bisa digeser dan
   di-resize dengan delapan handle; **Caption** dan `left`, `top`, `width`, `height`
   tetap tersedia untuk nilai tepat. Geometri memakai unit mentah vendor yang belum
   terverifikasi. Gunakan **Halaman desain** jika file memiliki beberapa halaman eksplisit.
   Untuk jenis khusus, Properti mengaktifkan bidang yang didukung. Nilai eksplisit Code 128
   dan QR memperbarui simbol di kanvas. Pilih subreport yang menunjuk `.yrf` dalam folder
   yang sama untuk memakai tombol **Buka YRF tertaut**.
3. Tekan **Simpan** untuk menulis ke file yang dibuka setelah pemeriksaan hash.
   **Code** menuju entri JSON objek terpilih. Gunakan **Edit source** untuk
   mengubah teks lalu **Simpan** untuk
   memvalidasi dan menulisnya. **Simpan salinan** membuat file terpisah dan
   memakai validasi yang sama untuk script dan objek vendor. Draft yang belum
   disimpan memunculkan pilihan
   Simpan / Buang / Batal saat keluar atau membuka file lain.
4. **+ New .yrf** menyediakan pembuatan eksperimental dengan template dan persetujuan
   eksplisit. **Formulir agunan kendaraan** tersedia sebagai native dan YRF eksperimental.
   YRF menyimpan nama binding field sederhana. Sumber data vendor dan pagination cetak
   tidak dihasilkan oleh preview lokal.

### Jika hasil belum seperti yang diharapkan

| Gejala | Yang bisa dicoba |
| --- | --- |
| Folder/file tidak terlihat | Pilih folder yang benar atau gunakan path manual, lalu periksa ekstensi dan daftar. |
| Panel Page tidak terlihat | Klik area kosong pada kertas untuk membatalkan pilihan objek. |
| Teks terpotong | Perbesar W/H, kecilkan font, dan baca warning overflow. |
| Tabel kosong / nilai `—` | Periksa JSON, nama dataset, binding path, nama kolom, lalu refresh Preview. |
| Preview/Export ditolak | Perbaiki JSON data contoh dan baca pesan kesalahan. |
| Save draf Code ditolak | Terapkan JSON yang valid; untuk membuangnya, kembali ke Home/project dan pilih Discard changes (perubahan lain yang belum disimpan juga dibuang). |
| Hasil PDF berbeda | Baca warning format, cek karakter, isi tabel, total, dan halaman secara manual. |
| `.yrf` tidak sesuai | Canvas hanya perkiraan; cek file salinan di runtime vendor dan jangan anggap skala telah terverifikasi. |

## Report Studio

Buka **Report Studio** dari Home. Gunakan **Panduan report** di workspace native maupun YRF untuk petunjuk singkat. Buka atau tutup band Structure dengan panah; memilih objek akan membuka band-nya.

1. Pilih **Open existing report** untuk memilih folder laporan dan memindainya secara
   lokal. Pada **Create new report**, gunakan **Choose report folder** untuk mengubah
   folder tujuan sebelum memilih template. Lokasi aktif ditampilkan dalam kolom **Folder laporan** yang bisa diedit.
2. Sidebar menampilkan file native `.report.json` dan `.yrf` dengan badge kecil serta path
   relatif. Search dan Refresh bersifat lokal; scan tidak menulis file.
3. Workspace memiliki **Design**, **Code**, dan **Preview**. Design mendukung geser,
   delapan handle resize, snap 1 mm (toggle atau tahan Alt), palette drag/klik untuk teks,
   field, tabel, formulir, gambar, kotak dan garis, plus properti, parameter dan band ulang.
4. Pilih objek lalu buka **Code** untuk menuju entri JSON objek tersebut. Draf
   terakhir yang valid tetap tersedia jika JSON gagal divalidasi.
   Simpan bersifat eksplisit dan ditolak selama draf Code belum diterapkan.
5. Inspector dibuka dengan toolbar format: preset gaya (Body/Heading/List/Caption),
   tebal, miring, garis bawah, coret, daftar butir/nomor, rata kanan-kiri, tinggi baris,
   jarak huruf, tebal/warna garis, bungkus teks, dan rotasi. Pilih beberapa objek dengan
   Shift/Cmd-click untuk meratakan, mengelompokkan, menggeser bersama, atau menghapusnya.
   Palette dikelompokkan (Teks & data, Tata letak, Tabel) dengan ikon dan bisa dilipat;
   Structure melipat setiap band agar laporan panjang tetap rapi. Baris **Gaya** menerapkan
   preset (Judul, Teks isi, Redup, Aksen, Kartu, Bahaya, plus List/Caption/Sorot/Header
   tabel untuk report). Palette Components di workspace React punya baris Gaya yang sama,
   dan menerapkannya menulis patch gaya ke source. File `.yrf` yang sudah ada juga punya
   palette Gaya dan kontrol gaya (tebal/miring/garis bawah, ukuran, warna, perataan) yang
   mengubah string `style` vendor dan memperbarui kanvas perkiraan; pilih beberapa objek
   dengan Shift/Cmd-click untuk meratakannya, lalu **Simpan**. Header laporan punya
   Edit tidak lagi meminta konfirmasi satu per satu: ubah apa pun, lalu **Simpan** untuk
   finalisasi (atau **Simpan & Build** untuk juga menjalankan `npm run build`). Undo/Redo
   berupa ikon (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z); Preview draft dan Buang draft ada di **⋯**.
   Keluar saat ada draft memunculkan Simpan & keluar / Buang & keluar / Tetap di sini.
   Panel report bisa di-resize dan dibuka/tutup; objek `.yrf` punya Layers (Depan/Belakang/
   Naik/Turun) dan warna Teks/Isi/Garis berlabel. Template baru **Pra-analisis kredit** dan **Memo persetujuan** menambahkan halaman
   ringkasan, header tabel dua tingkat, baris tersorot, narasi dan area tanda tangan. Di
   Structure gunakan ↑/↓ untuk mengubah urutan bagian dan **Pindah halaman sebelum** untuk
   memulai halaman baru. Header laporan punya tombol **Keluar** eksplisit. Aksi hapus berwarna merah.
6. `.yrf` dibuka di studio yang sama. Design menampilkan perkiraan, dan perubahan
   di Kode divalidasi saat disimpan. **Urungkan** dan **Ulangi** di Design berlaku
   untuk draft. **Simpan** memperbarui file yang dibuka setelah pemeriksaan hash.
7. Periksa peringatan format sebelum mengunduh hasil ekspor. Pilih **Tetap unduh**
   atau **Ganti format** setelah meninjau dampaknya. Ekspor tanpa peringatan
   langsung diunduh.

Di React Studio, pilih entri di **Changes** untuk membuka source. Untuk seleksi
kanvas yang ambigu, lihat **Kemungkinan lokasi source**. **Tutup tab, pertahankan
draft** menyimpan perubahan di draft proyek. **Buang draft** juga menghapus
snapshot pemulihan proyek.

Pada editor React, tab **Style** memiliki **Palet format** untuk memilih properti
seperti font, warna, border, garis bawah, wrap dan rotation; masukkan nilai CSS lalu
pilih **Terapkan ke draft**. Contoh: pilih `Underline / strikethrough`, masukkan
`underline`, lalu terapkan. Pilih **Tampilkan draft** untuk memperbarui canvas dan
**Simpan** untuk menulis source. Palet ini bekerja pada elemen dengan operasi style yang
tersedia; ia belum menyediakan preset laporan atau pembuatan daftar otomatis.
Di Report Studio, Align dan Group tersedia untuk pilihan dalam band yang sama;
pilih objek pada satu band agar posisi tidak bergeser keliru antarbagian halaman.

## Peta cepat workspace React dan laporan

```mermaid
flowchart LR
  H[Home] --> R[React UI/UX Tool]
  H --> S[Report Studio]
  R --> P[Pilih project dan analisis]
  P --> C[Pilih komponen di canvas]
  C --> I[Ubah properti atau event]
  I --> V[Review dan uji perubahan]
  S --> F[Pilih folder laporan]
  F --> L[Pilih laporan dari daftar]
  L --> D[Design: pilih, drag, resize]
  D --> A[Palette: tambah objek]
  A --> O[Properties: ubah nilai]
  O --> W[Save atau Simpan]
  W --> T[Periksa hasil dan data]
```

Di React, **Components** menyediakan komponen dan elemen yang dapat ditambahkan ke
container yang didukung. Di Report Studio, palette dan daftar objek dikelompokkan;
buka atau tutup kelompok untuk mengurangi scroll. Klik objek pada kertas untuk
melihat propertinya, atau pilih dari struktur di kiri. **Remove object** menghapus
objek terpilih dari draft; **Exit** meminta keputusan jika ada perubahan belum disimpan.
Untuk `.yrf`, Design menampilkan perkiraan. Gunakan **Urungkan** dan **Ulangi**
untuk mengelola draft. **Simpan** memperbarui file yang dibuka setelah pemeriksaan
hash. Periksa hasil cetak di WaiReport sebelum digunakan.

### YRF: melihat halaman dan mengedit beberapa objek

Report YRF terbuka dengan seluruh halaman terlihat. Gunakan **Pas halaman**, **Pas lebar**,
atau tombol zoom. Garis putus-putus oranye menandai batas kertas. **Tampilkan tersembunyi**
memunculkan objek dan bagian yang tidak dicetak WaiReport; tampilannya dibuat pudar.

Shift-klik beberapa objek untuk memilihnya, lalu geser salah satu untuk memindahkan semuanya
atau gunakan tombol perataan. Pilih **Simpan** untuk menulis perubahan.

### YRF: image and static layouts

Di Design YRF, pilih band lalu **Gambar**. Pilih objek gambar dan gunakan
**Import gambar** (PNG, JPEG atau WebP, maksimal 2 MiB). Ubah ukuran di canvas
atau Geometri, lalu **Simpan**. **Layout tabel** dan **Layout form** menambah
objek terpisah sebagai susunan statis. Periksa hasilnya di WaiReport.

### Native table columns and rows

Pilih tabel native untuk mengatur kolom pada Properties: field data, judul, lebar relatif, perataan dan format angka. Tambah atau hapus baris statis saat path binding kosong, atau isi path dataset untuk menggunakan sample data. Atur warna header dan garis, tebal garis, dan tinggi baris. Simpan, buka kembali, lalu periksa Preview dan warning PDF untuk nilai terpotong. Nilai persen memakai angka persen (13,5 ditulis 13.5 dan tampil 13,50%).


Untuk membuat total, pilih Field native dan isi dataset serta field seperti `lines.amount` pada **Buat total**. Pilih **Gunakan rumus total**, lalu Preview dengan sample data. Untuk group footer, `group.amount` memakai grup saat ini. Periksa hasil dan pembulatan dengan perhitungan independen.


Report native baru dimulai dengan A4 (210 × 297 mm); report yang sudah ada tetap menggunakan ukuran tersimpannya. Gunakan **Zoom in**, **Zoom out**, atau slider untuk mengubah tampilan layar. Aktifkan **Grid** dan **Penggaris** untuk merapikan; alat bantu tidak ikut dicetak. Pada YRF, penggaris menampilkan unit mentah yang belum terverifikasi. Pilih objek lalu atur **Background** dan **Border color**; mengubah warna garis mengaktifkan garis yang terlihat. Periksa Preview dan PDF. Tampilan warna YRF masih perkiraan dan perlu diperiksa di WaiReport.


Untuk judul tabel bertingkat, isi **Grup judul (opsional)** dengan nama yang sama pada kolom yang bersebelahan. Gunakan **Ulangi judul tabel di setiap halaman** untuk halaman lanjutan. Pilih **Tambah bagian narasi** di Struktur untuk teks sederhana yang berlanjut antarhalaman; periksa hasilnya karena pembungkusan teks masih perkiraan. Untuk warna bersyarat, pilih teks atau field, isi kondisi seperti `invoice.total > 100` dan atur warna di **Gaya bersyarat**. Kondisi berlaku di Preview/PDF; periksa dengan sample data.


Untuk menandai baris tabel, pilih tabel dan atur **Baris tabel bersyarat**, misalnya `row.amount < 0`, serta warna teks atau isi. Gunakan **Tambah aturan baris** untuk kondisi lain. Periksa baris yang memenuhi dan tidak memenuhi kondisi; warna dari aturan terakhir yang cocok akan digunakan.

### Header bertingkat dan gabung sel tabel native

1. Pilih tabel dan atur kolomnya terlebih dahulu. Pada **Struktur tabel lanjutan**, pilih **Edit baris header**.
2. Isi judul serta jumlah kolom dan baris yang dicakup. Pilih **Tambah baris header** untuk tingkat berikutnya. Span harus mengisi seluruh grid; perbaiki pesan merah sebelum menyimpan. Header khusus menggantikan grup judul kolom.
3. Pada **Gabung sel isi**, pilih **Tambah gabungan**. Isi baris dan kolom awal (keduanya dimulai dari 1), serta jumlah baris dan kolom yang digabung. Nilai yang tampil berasal dari sel pertama; rentang gabungan tidak boleh bertumpuk.
4. Isi **Sample data**, buka **Preview**, dan periksa setiap halaman sebelum menyimpan atau ekspor. HTML menjaga gabungan beberapa baris tetap bersama jika muat di satu halaman. Jika tidak muat, sel ditampilkan terpisah. PDF dan format lain dapat menyederhanakan hasil dan menampilkan warning.

Di **Struktur**, buka bagian untuk mengganti nama dan mengubah urutan layer objek di bagian tersebut. Pilih field data untuk memilih field dari sample data yang tersedia, atau isi binding path secara manual.

Daftar **Lapisan** untuk laporan native menampilkan objek pada bagian terpilih; objek
teratas berada paling depan. Pilih baris untuk memilih objek, cari berdasarkan tipe
atau ID, dan gunakan panah untuk memajukan/memundurkan objek atau membawanya ke
depan/belakang. Perubahan tetap draft sampai **Save** dan bisa di-Undo/Redo. Urutan
antarbagian belum dapat diubah melalui daftar ini.

Untuk gambar native, pilih **Penyesuaian gambar → cover** agar gambar memenuhi bingkainya. Atur **Posisi gambar horizontal (%)** dan **Posisi gambar vertikal (%)** dari 0 sampai 100 untuk memilih bagian yang terlihat; 50 berarti di tengah. Posisi yang sama digunakan di Design, Preview, dan PDF. Untuk gambar yang sudah diimpor, pilih **Potong gambar** dan tentukan area yang ingin
dipertahankan. **Terapkan potongan** mengganti gambar di draft dengan bingkai yang sama.
Gunakan **Undo** untuk memulihkan gambar semula.

### Parameter laporan

Pada sidebar laporan native, pilih **Tambah parameter**, isi nama seperti `customer`, pilih tipe, lalu isi nilai bawaan jika perlu. Pilih sebuah field dan gunakan `parameters.customer` sebagai binding path atau ekspresi. Untuk ekspresi, gunakan huruf, angka, dan underscore; awali nama dengan huruf atau underscore. Di **Sample data**, ganti nilai bawaan dengan `{"parameters":{"customer":"Contoh nasabah"}}`; Preview dan PDF memakai nilai tersebut. Preview dan ekspor menampilkan warning jika nilai wajib kosong atau tipenya salah; proses tidak diblokir. Periksa warning dan nilainya sebelum ekspor.
