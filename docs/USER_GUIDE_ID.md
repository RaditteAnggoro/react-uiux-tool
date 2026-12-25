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
- [Shortcut keyboard untuk React, report, dan `.yrf`](#11-shortcut-dan-aksesibilitas)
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
| Home | Panduan pengguna di depan, Buat Project Baru, Buka Project yang Sudah Ada, Studio Laporan, Project terakhir |
| Pemeriksaan Project | Hasil deteksi, cakupan pemeriksaan, kesiapan, status edit, peringatan |
| Panel kiri | Tab **Layer**, **Tambah**, dan **File** |
| Canvas | Preview nyata yang disetujui, Design/Code, lebar viewport, zoom |
| Panel kanan | Tab **Gaya**, **Props & event**, dan **Info** |
| Panel bawah | Pemeriksaan, Masalah, Perubahan, Console |
| Alur source | Draft-first: edit di memori; **Simpan** menulis source dengan cek konflik; **Save & Build** menjalankan build; **Perubahan** menampilkan objek yang berubah; review Git sebelum push |

Saat menutup tab, pilihan **Simpan draft berkas & tutup tab** dan
**Buang draft berkas & tutup tab** berlaku pada berkas sumber yang tercantum di dialog. Tab yang memakai berkas
itu berbagi draft. Pilih **Tutup tab, pertahankan draft** untuk menyimpan
perubahan di daftar **Perubahan**.

Tekan **Tab** setelah klik di canvas untuk menyembunyikan atau menampilkan kedua panel samping.
Tombol di header melipat satu sisi. Panel separator dapat di-drag atau diubah memakai tombol panah saat fokus. Ukuran
layar kecil tetap berguna untuk inspeksi, tetapi editor ini ditujukan untuk desktop.
Tombol **?** membuka panduan lokal serta informasi About/version.
Kartu Panduan Pengguna tampil sebelum seluruh aksi project agar cara menyimpan,
risiko preview, drag-and-drop, properti, event, dan batasan dapat dibaca lebih dahulu.

![Panduan interaktif di dalam aplikasi](screenshots/user-guide.png)

## 3. Mulai cepat

Pilih **Buka Project yang Sudah Ada** dan tentukan project React tepercaya. Baca
hasil pemeriksaan sebelum menjalankan preview lokal; pemeriksaan awal tidak menjalankan
script project. Di Studio, buka component di **File**, pilih objek JSX tetap di canvas atau **Layer**, lalu gunakan
kontrol Props/Events/Layout yang didukung. Perubahan dikumpulkan di draft
dan masuk ke project saat Anda memilih **Simpan**, jadi gunakan branch atau project latihan saat belajar dan review melalui Git sebelum push.

```mermaid
flowchart LR
  A[Buka project tepercaya] --> B[Baca hasil pemeriksaan]
  B --> C{Jalankan preview?}
  C -- Mulai preview lokal (satu klik) --> E[Preview Design]
  E --> D[Buka maksimal tiga tab halaman]
  D --> F[Pilih objek atau group logis]
  F --> G[Ubah properti, event, posisi, atau struktur ke draft]
  G --> H[Simpan atau Save & Build]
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
2. Masukkan absolute path folder induk atau gunakan **Jelajahi**. Folder harus sudah
   ada dan writable. Picker bekerja melalui OS bridge, bukan akses filesystem bebas
   dari halaman browser.
3. Isi nama folder dan periksa full target path. Spasi/Unicode didukung; path
   separator, nama device yang reserved, dan karakter tidak aman ditolak.
4. Pilih **Vite React** atau **Next.js App Router**, lalu pilih Kosong, Dashboard bisnis,
   Form entri data, atau Console operasional.
5. Pilih CSS biasa, CSS Modules, atau Tailwind v4. Starter Tailwind menyertakan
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
Pilih **Periksa saja** untuk lanjut tanpa eksekusi atau **Mulai preview lokal**.

| Status | Artinya |
| --- | --- |
| Bisa diedit | Operasi ini memiliki representasi source yang didukung |
| Terbatas | Sebagian operasi/properties bisa diedit, lainnya tetap milik source |
| Read-only | Bisa diinspeksi, tetapi rewrite aman belum tersedia |
| Belum dikenali | Kepemilikan/lokasi source belum cukup pasti |
| Error | Parsing/analisis gagal; baca penyebab yang ditampilkan |

Preview Design mendukung Vite/React dengan `index.html` konvensional. Mesin preview
Vite berjalan di memori dan tidak menjalankan script/config target. Custom plugin, SSR,
environment injection, atau alias dinamis mungkin belum tereproduksi. Memilih baris
component membuka tampilan Design terpisah. Provider context lokal yang dipakai component,
hook, dan component yang diimpornya dipasang otomatis sesuai urutan yang dibutuhkan. Provider
dinamis, router, atau dari package memiliki cakupan terbatas.
Popup yang dibuka lewat properti seperti `open` atau `isOpen` ditampilkan terbuka. Jika component
tidak menampilkan apa pun dengan props sekarang, atur props di **Board komponen** di atas canvas.
Untuk membuka tab lain, menu, atau popup, pilih **Interaksi** di atas canvas lalu klik layar seperti
pengguna aplikasi. Pilih **Interaksi** lagi untuk memilih dan mengedit isi yang sedang tampil. Tombol ini
tersedia untuk component yang dibuka di Design, tempat panggilan service dijawab kosong, dan tidak untuk
preview seluruh aplikasi. Pada isi yang hanya muncul dengan kondisi di kode (`open && …`), teks dan properti
literal sederhana bisa diedit. Kondisi, posisi, style, event, dan strukturnya tetap di kode.
Untuk Next App/Pages, pilih **Mulai runtime Next.js** setelah dependensi proyek
terinstal. Runtime loopback membaca source yang tersimpan. Masukkan path konkret
seperti `/products/DEMO-01` untuk membuka rute dinamis. **Lihat source rute** membuka
isi file saat runtime tetap berjalan. Seleksi visual dan overlay draft tersedia di editor Vite. Lihat [kompatibilitas](../COMPATIBILITY_MATRIX.md).

![Analisis project read-only sebelum menjalankan preview](screenshots/analysis.png)

## 6. Memilih element, mode, dan source

Dalam **Design**, arahkan mouse untuk melihat garis tipis. Setelah diklik, objek ditandai garis
biru dan label berisi namanya, sedangkan warna objeknya tetap terlihat. Objek lain yang ikut
terpilih juga bergaris biru. Panel kanan menampilkan nama objek, file, dan barisnya; tombol kode
di sebelahnya membuka baris itu di **Code**.

Anda juga bisa memilih dari **Layer**. Panah di depan baris membuka atau menutup isinya, dan
klik nama memilih objeknya. Klik component di **File** untuk membukanya di Layer dan mengganti canvas dari app entry ke desain component itu,
sehingga screen berbasis menu dapat diperiksa tanpa login. Gunakan **Preview aplikasi**
untuk kembali ke entry normal. Element dengan mapping belum jelas tidak dipaksa
menjadi editable.

Di Isolated Design, buka **Board komponen**, pilih preset Storybook literal atau
isi JSON props, lalu pilih **Terapkan props**. Beri nama dan simpan board untuk
dipakai lagi pada sesi tab browser, atau pindahkan preset dengan **Impor board**
dan **Ekspor board**. Gunakan **Props terdeklarasi** untuk teks, angka, boolean, dan pilihan.
**Pakai default** menghapus nilai itu dari preset. Gunakan **Provider preview** untuk memilih hingga empat provider
lokal yang diekspor dan menerima children tanpa prop wajib lain. Tambahkan dari
provider terluar ke terdalam. Untuk mengubah token CSS, buka **Info → Design token global**, pilih deklarasi `:root` yang unik,
lalu tinjau diff sebelum menerapkan. Dari mode Code,
**Buka source tersimpan di
VS Code** menuju file dan baris yang ditampilkan.

Design mencegat event aplikasi; interaksi runtime terbatas pada preview terkontrol.
Isolated Design mengarahkan request service fetch/XMLHttpRequest ke jawaban lokal kosong
agar screen menu dapat dibuka tanpa backend perusahaan. WebSocket/EventSource serta efek
saat halaman dibuka tetap dapat berjalan. Gunakan environment development yang dipercaya.

**Code** menampilkan source tanpa menjalankannya; untuk `.yrf` tersedia **Edit sumber** di tab **Kode**. Pilih **Lihat source** di sebelah nama file pada panel kanan untuk membuka barisnya di Code.
File tetap dapat diedit normal melalui VS Code. Setelah ada
external edit, lakukan re-analysis. Patch lama tidak boleh menimpa source yang baru.

![Seleksi Canvas dan Inspector dengan lokasi source](screenshots/canvas-inspector.png)

![Daftar component reusable dan elemen dasar visual](screenshots/component-palette.png)

![Penjelasan source yang read-only](screenshots/unsupported-id.png)

## 7. Halaman, tab, dan multi-selection

- **Mulai preview lokal** adalah satu-satunya klik persetujuan. Tidak ada dialog
  persetujuan kedua; pindah tab atau mengedit draft tidak meminta ulang.
- Route dibuka sebagai tab halaman, maksimal **tiga**. Route yang sudah terbuka
  mengaktifkan tab-nya; route keempat mengevict tab bersih atau meminta menutup tab
  dirty. Titik menandai draft belum disimpan. Menutup tab dirty menawarkan
  **Simpan draft berkas & tutup tab**, **Buang draft berkas & tutup tab**, atau
  **Tutup tab, pertahankan draft**.
- Klik label, input, atau ikon di dalam kontrol compound seperti `Form.Field` memilih
  logical owner, bukan hanya input dalam. Panel kanan menampilkan path source-nya.
- **Desktop** dirender pada lebar 1280 px lalu diskalakan agar pas; klik persentase zoom
  untuk memaskan lagi. **Lebar panel** memakai ruang yang ada. **Shift+click** juga menambah objek.
- **⌘+click** di macOS atau **Ctrl+click** di Windows/Linux menambah/menghapus objek
  logis dari seleksi. Satu drag atau nudge keyboard untuk multi-selection dicatat sebagai
  satu langkah draft. Align menampilkan pesan bila geometri tidak bisa diukur.
- Tarik salah satu dari delapan gagang untuk mengubah ukuran. Beberapa objek terpilih memakai
  satu bingkai, dan tiap objek tetap menempati bagiannya. Tata letak halaman bisa menahan ukuran
  sebuah objek; objek itu lalu kembali ke ukuran semula.
- Selama menarik, garis merah muda menunjukkan tepi atau titik tengah yang sejajar dengan objek
  tetangga atau wadahnya, dan angkanya adalah jarak ke sana. Tahan **Alt** untuk mematikannya dan
  **Shift** untuk bergerak di satu arah saja. Tetangga yang ikut terdorong tidak dipakai sebagai garis.
- Klik kanan sebuah objek, di canvas atau di **Layer**, untuk aksi yang berlaku. **Salin** dan
  **Tempel** bekerja di dalam satu component pada satu file. Salinan masuk ke wadah yang terpilih
  dan langsung terpilih. Objek dengan satu `id` atau `name` mendapat nilai baru; beberapa objek
  yang punya id perlu diduplikasi satu per satu.
- Klik dua kali teks biasa untuk mengeditnya di halaman. Teks yang dihasilkan kode tetap di kode.
- Tarik dari area kosong halaman untuk membuat kotak seleksi. Yang terpilih adalah objek yang
  masuk seluruhnya; satu kartu dihitung satu objek. Klik biasa tetap memilih container di
  bawah pointer, dan container yang sudah terpilih bisa digeser.
- Objek yang dikendalikan kode tidak ikut bergerak. Studio langsung memberi tahu saat objek
  itu ditarik. Pada pilihan campuran, objek lain bergerak dan objek tersebut tetap di tempat.
- Komponen date/range adalah satu unit logis: klik input, teks, atau tombol kalender
  memilih owner, bukan kontrol dalam yang terlepas.
- Drag seleksi memperbarui kanvas langsung dan **tidak** me-reload preview; daftar Perubahan
  mencatat objek yang dipindah. Edit struktural (insert/remove/teks) tetap menyinkronkan
  preview.
- Beralih ke **Code** saat objek terpilih membuka file objek itu dan menggulir ke barisnya.
  **Console** menyimpan warning/error, termasuk error yang tampil sebagai popup.

![Seleksi kanvas dan inspector berbasis source](screenshots/canvas-inspector.png)

![Palette komponen dan primitif visual](screenshots/component-palette.png)

## 8. Props, style, events, data, dan cakupan perubahan

**Props:** literal string/number/boolean dan literal child text yang didukung dapat
diubah. Untuk component project yang resolved, **Props & event** membaca deklarasi
prop TypeScript dan default destructuring JavaScript. Literal union menjadi pilihan,
dan prop literal opsional yang belum ada dapat ditambahkan ke pemakaian JSX.
Expression seperti `{customer.name}`, spread, dan controlled binding tetap dimiliki
source. Control yang terlihat tetap harus lolos validasi engine.
Elemen teks HTML kosong yang didukung, seperti paragraph, dapat diberi teks pertama
melalui **Isi teks**; expression dan container lain tetap perlu ditinjau di source.

**Gaya:** urutan tab ini selalu sama: **Transform** (posisi, ukuran, geser, ratakan), **Isi
teks**, **Teks** (preset, font, ukuran, warna, perataan), **Tampilan** (isi, garis, sudut),
**Tata letak**, dan **Struktur**. Kolom menampilkan nilai yang ditulis langsung di source;
**Dari CSS** berarti nilainya berasal dari class atau stylesheet. Perubahan masuk ke draft saat
Enter ditekan atau kolom ditinggalkan, dan Esc mengembalikan nilai sebelumnya. Warna diterapkan
satu kali, saat pemilih warna ditutup.

Jika beberapa objek dipilih, satu kolom mengubah semuanya, dan **Campuran** berarti nilainya
berbeda. **Props & event → Lanjutan** menampilkan daftar properti CSS lain yang bisa ditulis.

**Info** menunjukkan asal style: inline declaration, class, CSS variable, atau stylesheet
reference. Hanya source yang jelas dapat diedit. Class declaration berbeda dari computed cascade
browser; resolusi seluruh cascade belum tersedia. Token unik di `:root` teratas dapat diubah
lewat **Design token global** setelah diff-nya direview. Inline style edit memang perubahan
inline, bukan klaim mengedit aturan global; asal class dan stylesheet perlu diedit melalui file
source masing-masing. Tailwind standalone build/dev didukung starter, tetapi adapter preview
internal tidak memuat plugin Tailwind project.

**Event:** callback prop yang dideklarasikan (atau event React native yang
didukung) dapat ditambah/diganti dengan function yang sudah ditemukan pada owner.
Function wajib sudah callable dalam scope source tersebut. Tool tidak otomatis
membuat logic handler baru, imperative method component, backend action, hook logic,
data runtime, atau permission rules.
Untuk melepas binding bernama, pilih event lalu **Hapus event binding** dan
konfirmasi. Binding dihapus, tetapi function tetap ada. Expression inline tetap
dikelola di source dan tidak diubah lewat kontrol ini.

Mesin menentukan dan memeriksa cakupan perubahan sebelum menyimpan:

| Cakupan | Batas |
| --- | --- |
| Pemakaian JSX ini | Pemakaian JSX terpilih pada source file sebenarnya |
| Implementasi bersama | Perubahan definition bersama |
| Design token global | Perubahan terpisah yang direview untuk satu deklarasi unik di `:root` teratas |

Periksa usage yang ditemukan dan catatan cakupan scan. Mengedit DOM internal suatu
component bisa memengaruhi semua pemakainya; baca owner terlebih dahulu.
Scope instance tidak boleh diam-diam diperluas menjadi perubahan token global.

## 9. Struktur tetap dan alternatif keyboard

Panel kiri memiliki tiga tab:

- **File** berisi folder, file source, dan component React milik project, lengkap dengan
  pencarian. Klik component untuk membukanya di canvas; objeknya lalu tampil di Layer.
- **Layer** berisi objek JSX dari component yang dibuka. Pilih container tetap sebagai tempat
  penambahan.
- **Tambah** berisi elemen dasar di urutan pertama, lalu component visual reusable milik project.
  Menu bisnis di folder `views`, `pages`, `screens`, dan `routes` tetap berada di File. Provider,
  context, hook, service, store, dan utility tidak ditampilkan. Folder reusable seperti
  `components`, `ui`, `shared`, `common`, `controls`, `widgets`, dan design-system lebih
  diutamakan.

Buka **Tambah**, lalu drag item ke halaman. Container di bawah pointer diberi garis tepi, dan
garis biru menunjukkan apakah item masuk sebelum atau sesudah objek di bawah pointer. Jika
container itu dikendalikan kode, dipakai container terdekat di luarnya yang bisa diedit, atau
muncul keterangan bahwa tidak ada yang bisa ditambahkan di sana. **Tempat** di bagian **Elemen
dengan pengaturan** memberi pilihan yang sama tanpa menarik. Cara lain: pilih container, lalu drag item ke kartu target penyisipan.
Component project langsung menambahkan JSX dan relative import. Default export pola
`memo(forwardRef(...))` dikenali. Component baru dipilih otomatis agar prop dan
callback event dapat diatur. Klik item menjadi alternatif keyboard.

Kartu elemen dasar memakai ikon dan nama yang mudah dikenali seperti **Wadah**,
**Tombol**, **Paragraf**, **Judul**, **Bagian**, dan **Input teks**. Pengguna tidak
perlu mengingat tag HTML. Ikon component project juga membedakan tanggal, combo,
form, tabel, input, file, alert, dan layout yang umum.

Pilih subtree JSX yang sudah ada lalu buka **Struktur** di tab **Gaya**. Pilih
property literal `id`, `name`, `fromName`, `toName`, atau `*Id` di dalam subtree dan
isi nilai baru, kemudian pilih **Duplikasi**. Salinan dibuat di samping original dengan identity tersebut diganti.

**Elemen dengan pengaturan** di tab Tambah menambahkan elemen beserta nilai tetap yang diperiksa
dan event aman yang mereferensikan function dalam scope. Aksi yang didukung masuk ke draft.
Drag objek yang dipilih untuk memindahkannya. Tombol panah bergerak 1 px dan
Ctrl/Command+panah bergerak 8 px. Ctrl/Command+klik memilih beberapa objek; drag salah
satu objek untuk memindahkan kelompok. **Transform** meratakannya terhadap
sesama pilihan, wadahnya, atau halaman, dan membagi jarak tiga objek atau lebih. Untuk satu
objek, tombol ini ada di **Tata letak**. Gunakan **Hapus objek terpilih**,
Delete, atau Backspace untuk menghapus satu atau beberapa objek tetap yang didukung dari
layar yang sama dalam satu langkah. Command/Ctrl+Z
mengembalikan perubahan terakhir. **Pindah ke atas** dan **Pindah ke bawah** mengubah urutan
source. Tool tidak membuat logic handler baru.

Repeated nodes, struktur conditional nodes, slot ambigu, nesting invalid, dan dynamic container
diblokir. Component private/unresolved dan required props tidak ditebak. Baca alasan
locked lalu edit source jika operasi belum didukung.

## 10. Simpan, review Git, dan batalkan perubahan

Aksi visual yang didukung dikumpulkan di draft; **Simpan** menulisnya ke source.
Pengecualiannya token CSS, yang ditulis saat Anda menerapkan review-nya. Sebelum write,
engine memeriksa ulang path, hash hasil analisis, operasi, nesting, export, dan syntax.
Jika VS Code/proses lain telah mengubah file, write ditolak. Lakukan re-analysis lalu
coba lagi.

**Urungkan** (**Command/Ctrl+Z**) dan **Ulangi** (**Command/Ctrl+Shift+Z** atau
**Command/Ctrl+Y**) menelusuri langkah draft sampai kamu menyimpan atau membuangnya.
Setelah Simpan, Urungkan dapat memulihkan penyimpanan yang hanya mengubah satu file,
selama isi file itu masih sama. Lint, commit, dan push tidak dijalankan otomatis; build
hanya berjalan lewat **Build** atau **Save & Build**. Review file melalui workflow Git project
dan jalankan pemeriksaan project sebelum push.

## 11. Shortcut dan aksesibilitas

Klik canvas atau objeknya lebih dulu supaya canvas menerima tombol. Di Mac, pakai **Command**
untuk **Ctrl** dan **Option** untuk **Alt**. Daftar yang sama ada di aplikasi: **?** →
**Shortcut keyboard** di editor React, dan **Panduan report** → **Shortcut keyboard** di
Studio Laporan.

| Aksi | Editor React | Report native | Report `.yrf` |
| --- | --- | --- | --- |
| Tambah atau keluarkan objek dari pilihan | Shift+klik atau Ctrl+klik | Shift+klik atau Ctrl+klik | Shift+klik atau Ctrl+klik |
| Buat kotak seleksi dari area kosong | Memilih yang masuk seluruhnya | Memilih yang tersentuh | Memilih yang tersentuh |
| Pilih semua | Ctrl+A: yang bersebelahan, lalu satu tingkat di atasnya | Ctrl+A: satu bagian, lalu seluruh halaman | Ctrl+A: satu bagian, lalu seluruh halaman |
| Geser pilihan | Panah: 1 px | Panah: 1 mm | Panah: sekitar 1 mm |
| Geser lebih jauh | Ctrl+panah: 8 px | Shift+panah: 5 mm | Shift+panah: sekitar 5 mm |
| Ubah ukuran lewat keyboard | – | Alt+panah: 1 mm; Alt+Shift+panah: 5 mm | – |
| Tarik tanpa menempel ke garis bantu | Tahan Alt saat menarik | Tahan Alt saat menarik | Tahan Alt saat menarik |
| Tarik di satu arah saja | Tahan Shift saat menarik | Tahan Shift saat menarik | Tahan Shift saat menarik |
| Edit teks di halaman | Klik dua kali atau Ctrl+E | Klik dua kali atau Ctrl+E | Klik dua kali atau Ctrl+E |
| Salin, tempel, duplikasi | Ctrl+C, Ctrl+V, Ctrl+D | Ctrl+C, Ctrl+V, Ctrl+D | Ctrl+C, Ctrl+V, Ctrl+D |
| Grup, lepas grup | – | Ctrl+G, Ctrl+Shift+G | – |
| Ke depan, ke belakang | Ctrl+], Ctrl+[: satu posisi setelah atau sebelumnya di source | Ctrl+], Ctrl+[ | Ctrl+], Ctrl+[ |
| Hapus | Delete atau Backspace | Delete atau Backspace | Delete atau Backspace |
| Urungkan | Ctrl+Z | Ctrl+Z | Ctrl+Z |
| Ulangi | Ctrl+Shift+Z atau Ctrl+Y | Ctrl+Shift+Z atau Ctrl+Y | Ctrl+Shift+Z atau Ctrl+Y |
| Simpan | Ctrl+S | Ctrl+S | Ctrl+S |
| Geser canvas | Tahan Spasi lalu tarik | Tahan Spasi lalu tarik | Tahan Spasi lalu tarik |
| Zoom | Ctrl+scroll atau cubit | Ctrl+scroll atau cubit | Ctrl+scroll atau cubit |
| Pas halaman, 100% | Shift+1, Shift+0 | Shift+1, Shift+0 | Shift+1, Shift+0 |
| Menu objek | Klik kanan | Klik kanan | Klik kanan |
| Sembunyikan atau tampilkan panel samping | Tab, setelah klik di canvas | Tab, setelah klik di canvas | Tab, setelah klik di canvas |
| Kembali ke alat Pilih | Esc | Esc | Esc |
| Pindahkan tab palette | Alt+Kiri/Kanan | Alt+Kiri/Kanan | Alt+Kiri/Kanan |
| Ubah kolom angka | Panah atas/bawah: 1; dengan Shift: 10 | Panah atas/bawah: 1; dengan Shift: 10 | Panah atas/bawah: 1; dengan Shift: 10 |
| Terapkan atau kembalikan isian | Enter atau pindah dari kolom; Esc mengembalikan | Enter atau pindah dari kolom; Esc mengembalikan | Enter atau pindah dari kolom; Esc mengembalikan |
| Cari di Kode | Ctrl+F; Enter dan Shift+Enter berpindah hasil | – | – |
| Batalkan geseran | Esc | Esc | Esc |

### Alat dan palette

**Alat** ada di sebelah kiri canvas. Alat gambar dipakai sekali, lalu kembali ke **Pilih**.

| Alat | Editor React | Report native | Report `.yrf` |
| --- | --- | --- | --- |
| Pilih | Ya | Ya | Ya |
| Teks | Klik teks biasa untuk mengeditnya | Klik atau tarik untuk menambah teks | Klik atau tarik untuk menambah label |
| Kotak, garis, gambar | – | Tarik untuk menentukan ukuran, atau klik untuk ukuran biasa. Garis mengikuti sisi tarikan yang lebih panjang; gambar lalu meminta file | Tarik untuk menentukan ukuran, atau klik untuk ukuran biasa |
| Geser canvas | Tarik | Tarik | Tarik |
| Ambil warna dari layar | Jika browser mendukung | Jika browser mendukung | Jika browser mendukung |

**Palette** ada di bagian bawah panel kanan. Klik tab untuk membuka atau melipatnya, dan tarik tab
untuk mengubah urutannya. Browser mengingat keduanya.

- **Warna** mengubah teks, isi, atau garis semua objek terpilih, lewat pemilih warna, HEX, RGB, atau
  warna terakhir. Objek React juga punya **Opasitas**. Satu pilihan adalah satu langkah Undo.
- **Swatch** menampilkan warna yang sudah dipakai. Di React isinya variabel CSS milik project, dan
  objek menyimpan rujukannya, misalnya `var(--brand)`. Di report native isinya warna report dan warna
  yang kamu simpan dengan **Simpan warna ini**; di file `.yrf`, warna yang dipakai di file itu. Objek
  report mendapat salinan warnanya.
- **Gaya** (report native) menyimpan tampilan sebuah objek dengan nama, lalu menerapkannya ke objek
  lain. Gaya disimpan di dalam file report.

![Palette Swatch dengan variabel warna sebuah project React](screenshots/color-swatches.png)

Di report native, **Tambah → Potongan pakai ulang** menyimpan objek terpilih untuk dipakai di report mana
pun. Isinya hanya ada di browser ini.

### Teks di sekitar objek

Pilih gambar, kotak, chart, atau barcode, lalu buka **Teks di sekitar objek** di panel kanan.

| Posisi teks | Report native | Editor React | Report `.yrf` |
| --- | --- | --- | --- |
| Di depan / di belakang teks | Ya | Ya | Ya, lewat urutan gambar |
| Kotak, Atas dan bawah | Ya | Ya, kecuali di layout flex, grid, atau absolute | – |
| Rapat | Ya | Untuk gambar | – |
| Tembus | Ya | – | – |
| Sebaris dengan teks | – | Ya | – |

![Teks artikel yang mengikuti garis luar gambar balon](screenshots/report-text-wrap.png)

Di report native kamu juga bisa memilih:

- **Teks di**: kedua sisi, satu sisi, atau sisi yang lebih luas.
- **Jarak ke teks**, dalam milimeter.
- **Edit kontur** (Rapat dan Tembus): tarik titiknya atau tekan **+** untuk menambah. Dengan keyboard, panah
  menggeser titik, dengan Shift langkahnya lebih besar, dan Delete menghapusnya. **Ikuti gambar** membuat kontur
  dari bagian gambar transparan yang terlihat.
- **Bergerak bersama**: objek mengikuti teks di bagian yang sama saat teks itu dipindah.
- **Pakai untuk objek baru**: gambar, kotak, dan barcode baru memakai posisi teks ini di browser ini.

Teks di Desain, pratinjau, HTML, dan PDF turun baris di kata yang sama. Jika teks tidak lagi muat di kotaknya,
Desain menandainya dan ekspor memberi peringatan; tinggikan kotaknya atau kecilkan objeknya.

Di React, satu pilihan menulis beberapa properti CSS dan menjadi satu langkah undo.

Tombol ini berlaku di seluruh aplikasi:

- **Esc** menutup dialog aktif. Di editor React, tombol ini juga mengosongkan pilihan.
- **Tab/Shift+Tab** berpindah antar kontrol dan di dalam dialog.
- **Tombol panah** mengubah lebar panel saat pemisahnya terfokus dan menelusuri tree source.

Saat kamu mengetik di kolom teks, tombol ini berlaku untuk kolom itu dan tidak mengubah canvas.
Ctrl+S tetap menyimpan, termasuk nilai yang sedang diketik. Tombol pindah dan tambah tersedia sebagai alternatif drag-and-drop.
Di Mac, Safari dan Chrome juga memakai Command+[ dan Command+] untuk riwayat halaman. Studio
mengambil alih keduanya saat canvas aktif, tetapi ini belum diperiksa di Safari.

Simpan otomatis dan command palette belum tersedia di editor React.

![Theme dark Studio](screenshots/dark.png)

## 12. Troubleshooting dan privasi

| Masalah | Langkah berikutnya |
| --- | --- |
| Picker tidak tersedia | Paste absolute path; picker Linux memerlukan `zenity` |
| Project tidak dikenali | Pilih package aplikasi yang berisi `package.json` |
| Warning source non-UTF-8 | File yang disebutkan dilewati dengan aman; konversi secara eksplisit memakai editor yang memahami encoding jika file harus diperiksa atau diedit |
| Preview kosong/gagal | Cek entry/dependency, Masalah/Console, provider, dan batas adapter |
| Element locked | Baca alasan source/editability; pakai Code atau VS Code |
| Klik terlihat tidak memilih apa pun | Pastikan mode Design dan cari garis biru dengan nama objeknya; hover tidak menampilkan nama |
| Objek baru ingin dihapus | Pilih objek, lalu gunakan ikon tempat sampah di sebelah namanya pada panel kanan atau Delete/Backspace |
| Command/Ctrl+Z tidak bekerja | Selesaikan edit field aktif; setelah Simpan, hanya penyimpanan satu file yang bisa dibatalkan dan perubahan file dari luar akan memblokirnya |
| Menu bisnis muncul di Tambah | Periksa ulang project setelah update; views/pages/screens/routes berada di File, sedangkan Tambah hanya untuk component visual reusable |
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
- **Layer:** objek JSX dari component yang dibuka, atau bagian dan objek pada laporan.
- **Panel kanan (inspector):** pengaturan dan informasi objek terpilih.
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

### Mulai dari Home

1. Dari Home pilih **Studio Laporan**, nama Report Studio dalam mode Indonesia.
2. Pilih **Buat laporan baru**, lalu **Pilih folder laporan** untuk mengubah folder tujuan. Untuk membuka laporan yang sudah ada, pilih **Buka laporan yang ada** agar dialog folder terbuka. Path lengkap juga bisa dimasukkan di **Folder laporan** lalu diterapkan lewat **Pakai folder**.
3. Pilih template dan **Buat laporan**, atau pilih laporan yang ada dari daftar. Gunakan **Kembali ke beranda** untuk keluar.

Membuka project tidak berarti seluruh jenis laporan dapat diedit. `.report.json` adalah sumber laporan native; file ekspor seperti PDF bukan otomatis file desain yang dapat dibuka kembali untuk diedit.

### Kenali meja kerja

| Bagian | Gunanya |
| --- | --- |
| Kiri: **Layer**, **Tambah**, **File**, **Data** | Pilih bagian dan objek, tambah objek, buka laporan, serta isi data contoh dan parameter. |
| Tengah: canvas | Lihat halaman, pilih objek, lalu tarik untuk memindahkan atau tarik handle di tepi untuk mengubah ukuran. |
| Kanan: pengaturan objek terpilih | Ubah isi, posisi, ukuran, warna, font, dan properti lain sesuai jenis objek. |
| Atas: Desain, Kode, Pratinjau | Susun tampilan, lihat/edit JSON native, atau lihat hasil dengan data contoh. |

Untuk menambah objek native, buka **Tambah** di kiri, lalu klik objeknya atau tarik ke band yang sesuai. Klik objek untuk memilihnya. Tarik handle pada tepi/sudut untuk mengubah ukuran; gunakan kolom ukuran bila butuh angka tepat. Gunakan Undo jika salah. Snap membantu merapikan posisi; matikan bila tidak diperlukan. Tidak semua objek atau format mendukung semua operasi.

### Data contoh dan pengulangan

1. Isi **Data contoh** dengan JSON objek, atau gunakan **Impor data (CSV/JSON)**. Pilih tabel yang terikat ke dataset tujuan sebelum impor; data lain yang sudah ada tetap dipertahankan.
2. Periksa nama dataset, kolom dan baris contoh. Contoh: dataset `lines` dapat berisi baris barang dengan kolom `description` dan `amount`.
3. Bind tabel atau field ke dataset/kolom yang sesuai, lalu pilih **Pratinjau**. Band detail/tabel dapat mengulang baris pada fitur yang didukung; pastikan jumlah baris dan total benar.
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

### Simpan, lihat Kode, dan ekspor

- **Simpan** menyimpan sumber `.report.json`; jika ada perubahan di tab Kode yang belum diterapkan, pilih **Terapkan JSON** atau buang perubahan dulu. Saat berpindah laporan, baca pilihan **Simpan lalu lanjut**, **Buang perubahan**, atau **Batal**.
- **Pratinjau** menunjukkan hasil renderer native dengan data contoh. **Ekspor** membuat dokumen PDF, HTML, CSV, XLSX, atau DOCX; baca warning sebelum menggunakan hasilnya.
- CSV berisi data tabel. XLSX membuat satu worksheet per tabel. PDF menggambar chart dan crosstab sesuai ruang yang tersedia. PDF memberi peringatan jika karakter perlu diganti dengan `?` atau konten berpotensi terpotong.
- Ekspor bukan bukti kesamaan cetak antarformat. Review sumber dan uji hasil dengan data serta aplikasi tujuan sebelum dipakai untuk keputusan bisnis.

### Membuka `.yrf` yang sudah ada

1. Pilih **YRF (.yrf)** dan pilih folder, lalu pilih file dari daftar; path manual tersedia sebagai cadangan.
2. **Desain (perkiraan)** menampilkan struktur dan posisi perkiraan. Pilih objek untuk memeriksa properti. Di **Kode**, pilih **Edit sumber** untuk mengubah draft dan **Simpan** untuk memvalidasi dan menulisnya ke file asli. Script vendor tetap tidak aktif saat inspeksi.
3. Edit report lalu pilih **Simpan** untuk memperbarui file asli setelah pemeriksaan hash. Pembuatan `.yrf` baru meminta persetujuan bahwa hasilnya eksperimental.

Saat objek ditambah atau dihapus, **Simpan** membandingkan daftar objek band
sebelum dan sesudah perubahan draft. Hasil renderer vendor belum terverifikasi.
4. Unit, tampilan cetak, dan file yang dibuat/diubah belum divalidasi oleh renderer vendor. Cek salinan dalam WaiReport dengan data uji dan bandingkan total, barcode, halaman, dan cetakan sebelum digunakan.

Jika folder tidak muncul, pilih kembali folder yang benar; jika file berubah di luar aplikasi, buka ulang sebelum menyimpan. Jangan menganggap hasil preview sebagai bukti bahwa fungsi atau angka bisnis sudah benar.

### Latihan lengkap: buat invoice percobaan

Gunakan data rekaan saat belajar. Istilah pada tombol mengikuti bahasa aplikasi;
panduan ini juga menyertakan nama English agar mudah dicari.

1. Di Home pilih **Studio Laporan / Report Studio**, lalu **Buat laporan baru / Create new
   report**. Gunakan **Pilih folder laporan / Choose report folder** untuk memilih folder latihan. Jika picker OS gagal, isi path di **Folder laporan** dan
   tekan **Pakai folder / Use folder**. Pastikan path yang tampil benar.
2. Di **Template**, pilih **Invoice / faktur**. Pilih **Gaya / Style family**, misalnya
   Corporate Navy, isi **Nama file / File name**, lalu tekan **Buat laporan / Create report**.
   Perubahan desain disimpan sebagai `.report.json` di folder laporan.
3. Lihat **Layer / Layers** di kiri. Setiap *band* adalah bagian halaman,
   misalnya header, detail, atau footer; nama objek ada di bawah band-nya. Klik nama
   objek untuk menemukannya di canvas. Klik area kertas kosong untuk kembali ke
   pengaturan halaman di panel kanan.
4. Ubah judul laporan pada kotak di bagian atas. Perhatikan status **Ada perubahan
   belum tersimpan / Unsaved changes**. Tekan **Simpan / Save** setelah selesai.

### Mengatur kertas dan posisi objek

Saat tidak ada objek dipilih, panel kanan menampilkan **Halaman / Page**:

| Kontrol | Contoh dan hasil |
| --- | --- |
| Ukuran halaman / Page size | Pilih A4, A5, Letter, atau Legal; A4 berukuran 210 × 297 mm. |
| Orientasi / Orientation | Potret untuk tegak; Lanskap untuk mendatar. |
| Margin (mm) / Margins | Jarak isi dari tepi kertas dalam mm. Coba isi `10` pada setiap sisi. |
| Zoom | Geser slider di atas canvas untuk memperbesar tampilan; ini bukan ukuran cetak. |
| Snap 1 mm | Membulatkan gerakan dan resize ke kisi 1 mm; tahan Alt saat menarik untuk melewati snap sementara. |

Objek menggunakan **X** (jarak dari kiri), **Y** (jarak dari atas band), **L**
(lebar, W dalam mode English), dan **T** (tinggi, H dalam mode English). Angka-angka ini dalam mm pada laporan native. Untuk
latihan, pilih judul lalu masukkan `X = 10`, `Y = 2`, `L = 80`, `T = 10`.
Pastikan tinggi cukup untuk font, dan perhatikan warning jika isi melewati kotak.
Klik area kosong jika ingin kembali mengatur kertas.

### Menambah, memindahkan, dan mengubah ukuran

1. Di panel kiri, buka **Layer / Layers** dan pilih band tujuan, lalu buka **Tambah / Add**.
2. Untuk drag and drop, tekan dan tahan **Tambah teks / Add text**, tarik ke dalam
   band di kertas, lalu lepaskan. Objek baru muncul dan dipilih. Cara lain: klik
   tombol tersebut untuk menambah objek di band yang dipilih.
3. Pilih objek pada canvas atau namanya di Layer. Tarik bagian tengah objek
   untuk memindahkannya. Untuk resize, tarik kotak kecil pada sisi atau sudut
   objek; periksa nilai X/Y/L/T di kanan agar hasilnya tepat. Tarik ke bagian lain untuk
   memindahkannya ke sana; objek yang tidak muat kembali ke tempatnya disertai pesan.
   Beberapa objek terpilih menjaga jaraknya dan berhenti di tepi area cetak.
4. Coba juga **Tambah kotak**, **Tambah garis**, **Tambah gambar**, **Nomor halaman**, dan **Tanda tangan**. Duplikasi objek terpilih
   dengan tombol duplikasi bila tersedia atau `Cmd+D` di Mac / `Ctrl+D` di Windows.
   Hapus lewat **Hapus elemen**. Gunakan Undo bila salah.
5. Untuk teks, ubah **Isi / Content** di kanan; teks juga dapat diedit langsung
   dengan double-click. Atur ukuran kotaknya jika teks terpotong.

Contoh: tarik **Tambah teks** ke band header, isi `INVOICE LATIHAN`, set L `80`, T
`10`, ukuran font `16`, dan warna biru. Simpan, lalu buka Pratinjau untuk memeriksa
apakah tulisan terbaca dan berada di tempat yang benar. Gerakan di editor berlaku
untuk laporan native; editor `.yrf` memiliki kemampuan berbeda di bawah.

| Shortcut saat canvas aktif | Fungsi |
| --- | --- |
| Tombol panah | Pindahkan semua objek terpilih 1 mm; tambahkan Shift untuk 5 mm. |
| Alt + panah | Ubah lebar/tinggi; tambahkan Shift untuk langkah 5 mm. |
| Delete / Backspace | Hapus semua objek terpilih. |
| Cmd/Ctrl + Z; Cmd/Ctrl + Shift + Z atau Y | Undo; Redo. |
| Cmd/Ctrl + D; Cmd/Ctrl + S | Duplikasi; simpan. |
| Cmd/Ctrl + C, V, A | Salin, tempel, pilih semua. |
| Cmd/Ctrl + G; Cmd/Ctrl + Shift + G | Grup; lepas grup. |
| Cmd/Ctrl + ]; Cmd/Ctrl + [ | Ke depan; ke belakang. |
| Cmd/Ctrl + E | Mulai edit objek yang mendukung edit teks. |

### Mengisi nilai dan tampilan objek

Pilih objek terlebih dahulu. Kontrol tertentu hanya muncul untuk tipe yang sesuai.

| Properti | Cara mencoba |
| --- | --- |
| Isi / Content, Label | Masukkan teks tetap, misalnya `Nama pelanggan`. Label dan Isi tersedia bila objek memilikinya. |
| X, Y, L, T | Masukkan posisi dan ukuran secara presisi; cek kembali setelah mengubah margin. |
| Ukuran font, Jenis font, Ketebalan, Miring | Misalnya ukuran `12`, jenis `Arial`, ketebalan `700` untuk tebal, lalu centang Miring bila perlu. Hasil font dapat berbeda pada ekspor. |
| Warna, Latar, Perataan | Pilih warna teks/latar, lalu Kiri, Tengah, atau Kanan. Tidak semua renderer mendukung seluruh styling dengan hasil sama. |
| Path binding | Pada objek `field`, isi lokasi data seperti `invoice.customerName`; ini membaca data, bukan teks tetap. |
| Ekspresi | Pada `field`, contoh yang disediakan editor adalah `SUM(group.principal)` untuk konteks grup yang sesuai. Cek hasil terhadap perhitungan manual. |
| Dataset | Pada objek `table` dengan dataset yang tersedia, pilih dataset untuk baris tabel. Kolom tetap bergantung pada definisi tabel/template. |
| Arah, Gaya garis, Ketebalan | Pada garis, pilih mendatar atau tegak, dan penuh, putus-putus, atau titik-titik. Desain, Pratinjau, dan PDF menampilkan garis yang sama. Pakai **Rotasi** untuk garis miring. |
| Teks nomor halaman | Pada nomor halaman, `{page}` adalah halaman dan `{total}` jumlah halaman, misalnya `{page} / {total}`. |
| Pilih gambar, Teks alternatif, Penyesuaian gambar | Pada objek gambar, pilih PNG/JPEG/WebP maksimal 25 MiB; isi deskripsi; `contain` menjaga gambar utuh, `cover` mengisi kotak dan dapat memotong tepi. |

Ada tiga cara menambah gambar:

- Klik **Tambah gambar** lalu pilih satu atau beberapa file. Gambar masuk ke band terpilih.
- Jatuhkan file dari komputer ke halaman. Gambar muncul di posisi pointer, atau mengisi bingkai
  gambar kosong di bawahnya.
- Salin gambar lalu tempel di halaman. Setelah sebuah gambar diklik, tempel akan menggantinya.

Gambar memakai ukurannya sendiri, atau sebesar yang muat di band dan halaman, dengan proporsi tetap.
Tarik **Tambah gambar** ke halaman untuk membuat bingkai kosong, lalu double-click bingkai itu untuk
memilih file nanti. Setelah itu atur L/T, penyesuaian, latar, dan garis, lalu lihat Pratinjau. File di
atas 2 MiB atau 10 juta piksel diperkecil; WebP dan jenis PNG yang tidak bisa dicetak PDF dikonversi. JPEG CMYK masih
menghasilkan warning PDF. Satu laporan memuat maksimal 5 MiB termasuk semua gambarnya. XLSX/DOCX tidak
mengekspor gambar. Gambar disimpan di source; jangan masukkan gambar rahasia ke dokumen yang dibagikan.

#### Tanda tangan atau logo yang beda per cabang

1. Klik **Gambar dari data**. Bingkainya menampilkan nama field.
2. Di panel kanan, ketik fieldnya, misalnya `branch.signature`.
3. Klik **Pilih gambar contoh** untuk melihat gambarnya di Desain. Gambar itu masuk ke data contoh, bukan
   ke file report.

Di data kamu, field itu berisi gambar PNG, JPEG, atau WebP dalam base64, dengan atau tanpa
`data:image/png;base64,` di depannya. Kalau gambarnya tidak ada, tempat itu tercetak kosong dan ekspor
menyebut berapa tempat yang kosong. PDF tidak bisa mencetak WebP dari data, jadi pakai PNG atau JPEG.
Kosongkan field untuk kembali memakai satu gambar tetap.

#### Watermark

Klik **Watermark** untuk menaruh DRAFT di tiap halaman. Klik bagian halaman yang kosong, lalu buka
**Watermark** di panel kanan untuk mengubah teks, arah, atau warnanya. Teks yang dikosongkan menghapus
watermark. Watermark tampil di Pratinjau, HTML, dan PDF. CSV, XLSX, dan DOCX tidak memuatnya dan memberi
peringatan.

#### Tanggal cetak dan terbilang

- **Tanggal cetak** mencetak hari saat ekspor. Pilih tanggal pendek, panjang, atau lengkap di **Format
  tanggal**.
- **Terbilang** menulis jumlah uang dalam huruf, misalnya "Satu juta lima ratus ribu rupiah". Isi
  field di **Jumlah**, misalnya `invoice.total`, atau rumus seperti `SUM(lines.amount)`, dan kata
  setelah angkanya di **Kata mata uang**. Field dari sebuah daftar memakai baris pertamanya, sama
  seperti field lain. Untuk total semua baris, pakai `SUM`.

Keduanya adalah field dengan rumus, jadi kamu juga bisa mengetik `FORMAT_DATE(TODAY(), "long")` atau
`TERBILANG(invoice.total, "rupiah")` di **Ekspresi**.

#### Grafik

Klik **Grafik** lalu pilih **Batang**, **Garis**, atau **Lingkaran**. Dengan **Nilai yang diketik** kamu
mengisi kategori dan nilainya sendiri. Untuk memakai data, pilih daftarnya di **Data**, lalu kolom untuk
**Kategori** dan **Nilai**. Daftar itu berasal dari **Data contoh**, jadi muat datanya dulu.

Grafik mencetak paling banyak 40 baris. Grafik lingkaran menamai paling banyak delapan bagian dan
menggabungkan yang terkecil sebagai "Lainnya". Angka di sumbu mengikuti bahasa report.

**Nomor halaman** masuk ke header atau footer halaman yang terpilih. Jika band lain yang terpilih, nomor
masuk ke footer halaman, yang dibuat bila laporan belum punya, sehingga tercetak di setiap halaman.
Tarik tombolnya untuk menaruhnya di tempat lain.

**2, 3, atau 4 tanda tangan** menambah kolom berisi peran, ruang tanda tangan, garis, nama, dan tanggal
di band tersendiri di akhir laporan, yang selalu utuh di satu halaman. Tarik tombolnya untuk menaruhnya
di band lain. Kata-katanya mengikuti bahasa laporan. Blok ini satu grup: double-click blok, lalu
double-click teksnya, untuk mengubah isinya.

### Data, parameter, pengulangan, dan total

**Data contoh** adalah nilai untuk mencoba laporan; data ini bukan koneksi otomatis
ke database produksi. Pada contoh berikut `invoice` adalah satu objek, sedangkan
`lines` adalah daftar dua baris. Di tab **Data** pada panel kiri, bagian **Data contoh / Sample data**,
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

1. Dalam template invoice, pilih field pelanggan dari Layer atau canvas dan periksa
   **Path binding** `invoice.customerName`. Pratinjau seharusnya membaca `Toko Contoh`.
2. Pilih tabel dan pastikan **Dataset** adalah `lines`. Buka **Pratinjau** lalu periksa
   apakah dua baris Buku dan Pensil muncul pada kolom yang cocok. Jika tidak,
   periksa dataset, definisi kolom dan warning; jangan menganggap semua template
   otomatis mempunyai kolom yang sama.
3. Untuk mencoba total, pilih field yang memang mendukung Ekspresi dan gunakan
   ekspresi yang sesuai dengan grup dan kolom template. Misalnya
   `SUM(group.principal)` hanya relevan bila grup memiliki kolom `principal`; jangan
   memakainya untuk kolom `amount` tanpa memeriksa struktur. Bandingkan total dengan
   hitungan sendiri. Invoice contoh di atas berjumlah 30.000.
4. Alternatif input: pilih tabel tujuan lalu **Impor data (CSV/JSON)**. CSV harus
   punya header kolom; file JSON bisa berupa array baris atau objek dataset. Impor
   menggabungkan dataset lain yang sudah ada, tetapi mengganti dataset tujuan yang
   bernama sama. Batas file impor 2 MiB. Perbaiki JSON sebelum Pratinjau/Ekspor.

Jika yang kamu maksud **parameter laporan** adalah tanggal, nomor kontrak, atau
nama pelanggan, masukkan nilai contoh di Data contoh dan hubungkan field dengan
Path binding yang sesuai. Saat ini tidak ada formulir parameter runtime terpisah,
koneksi database otomatis, atau pembuat query di layar ini. Pengaturan ukuran kertas,
orientasi, dan margin ada di panel Halaman seperti dijelaskan di atas.

### Kode, Pratinjau, ekspor, dan menyimpan

- **Desain**: ubah objek secara visual. **Kode**: edit draf JSON native lalu tekan
  **Terapkan JSON**; JSON tidak valid tidak menggantikan desain terakhir yang valid.
  Draf tetap ada saat pindah tab; terapkan draf sebelum Simpan. Untuk membuangnya, kembali ke Home dan pilih **Buang perubahan**; ini juga membuang perubahan laporan lain yang belum disimpan.
- **Pratinjau**: perbarui tampilan menggunakan data contoh. Pratinjau tidak otomatis
  menyimpan sumber. Klik **Perbarui pratinjau** setelah memperbarui data.
- **Simpan** menyimpan sumber native. Jika muncul pilihan **Simpan lalu lanjut / Buang
  perubahan / Batal**, pilih simpan dan lanjut, buang perubahan dan lanjut, atau
  tetap di editor. Jika file berubah di luar aplikasi, buka ulang sebelum menyimpan.
- Pilih format lalu tekan **Ekspor**. PDF cocok untuk memeriksa halaman; HTML untuk
  browser; CSV untuk data tabel; XLSX untuk spreadsheet; DOCX untuk dokumen. Hasil
  ekspor adalah output, bukan sumber desain `.report.json`.
- Baca peringatan sebelum mengunduh. PDF dapat memotong konten atau mengganti
  karakter dengan `?`. CSV menghilangkan layout. XLSX membuat satu worksheet per
  tabel dan DOCX memuat judul serta tabel laporan.
  Periksa angka, baris, tampilan, dan hasil cetak sendiri sebelum penggunaan bisnis.
  Kemampuan tiap format tercantum dalam [matriks kompatibilitas](../COMPATIBILITY_MATRIX.md).

### Latihan membuka dan mengubah `.yrf`

Saat file terbuka, objek teks pertama dipilih otomatis. Klik objek lain pada halaman
atau Layer. Ubah **Teks** di kanan, lalu pilih **Simpan**. Double-click
objek teks juga memfokuskan kolom teks. Untuk textbox dengan properti `dataField`,
kolom **Field data** mengubah nama binding yang sudah ada. Garis yang menyimpan
titik ujung dapat dipilih dan dipindahkan. Perubahan
textbox/binding bersifat eksperimental dan perlu diuji di runtime vendor.

Di tab **Tambah** sebelah kiri, klik **Teks**, **Field**, **Kotak**, atau **Garis** untuk
menambah ke band objek terpilih, atau tarik tombol ke band pada halaman. Pilih objek
untuk mengubah teks, posisi, ukuran, binding, dan properti string/angka/boolean yang ada di
panel kanan. Nilai terstruktur dapat diubah melalui **Kode**. Klik **Simpan**
setelah selesai; objek baru dan tampilannya masih perlu diverifikasi di WaiReport.
Untuk menghapus, pilih objek lalu klik **Hapus objek**; perubahan baru ditulis saat
kamu menyimpan laporan.

1. Tekan **YRF (.yrf)**, pilih folder, lalu pilih file dari daftar; atau masukkan
   path file dan tekan **Buka .yrf**. **Desain (perkiraan)** memperlihatkan
   perkiraan proporsi, bukan hasil cetak vendor yang pasti.
2. Pilih objek pada Layer atau canvas. Objek yang didukung bisa digeser dan
   di-resize dengan delapan handle; **Teks** dan `left`, `top`, `width`, `height`
   tetap tersedia untuk nilai tepat. Geometri memakai unit mentah vendor yang belum
   terverifikasi. Gunakan **Halaman desain** jika file memiliki beberapa halaman eksplisit.
   Untuk jenis khusus, panel kanan mengaktifkan bidang yang didukung. Nilai eksplisit Code 128
   dan QR memperbarui simbol di kanvas. Pilih subreport yang menunjuk `.yrf` dalam folder
   yang sama untuk memakai tombol **Buka YRF tertaut**.
3. Tekan **Simpan** untuk menulis ke file yang dibuka setelah pemeriksaan hash.
   **Kode** menuju entri JSON objek terpilih. Gunakan **Edit sumber** untuk
   mengubah teks lalu **Simpan** untuk
   memvalidasi dan menulisnya. **Simpan salinan** membuat file terpisah dan
   memakai validasi yang sama untuk script dan objek vendor. Draft yang belum
   disimpan memunculkan pilihan
   Simpan / Buang / Batal saat keluar atau membuka file lain.
4. **+ .yrf baru** menyediakan pembuatan eksperimental dengan template dan persetujuan
   eksplisit. **Formulir agunan kendaraan** tersedia sebagai native dan YRF eksperimental.
   YRF menyimpan nama binding field sederhana. Sumber data vendor dan pagination cetak
   tidak dihasilkan oleh preview lokal.

### Jika hasil belum seperti yang diharapkan

| Gejala | Yang bisa dicoba |
| --- | --- |
| Folder/file tidak terlihat | Pilih folder yang benar atau gunakan path manual, lalu periksa ekstensi dan daftar. |
| Panel Halaman tidak terlihat | Klik area kosong pada kertas untuk membatalkan pilihan objek. |
| Teks terpotong | Perbesar L/T, kecilkan font, dan baca warning overflow. |
| Tabel kosong / nilai `—` | Periksa JSON, nama dataset, binding path, nama kolom, lalu perbarui Pratinjau. |
| Pratinjau/Ekspor ditolak | Perbaiki JSON data contoh dan baca pesan kesalahan. |
| Simpan draf Kode ditolak | Terapkan JSON yang valid; untuk membuangnya, kembali ke Home dan pilih **Buang perubahan** (perubahan lain yang belum disimpan juga dibuang). |
| Hasil PDF berbeda | Baca warning format, cek karakter, isi tabel, total, dan halaman secara manual. |
| `.yrf` tidak sesuai | Canvas hanya perkiraan; cek file salinan di runtime vendor dan jangan anggap skala telah terverifikasi. |

## Report Studio

Buka **Studio Laporan** dari Home. Gunakan **Panduan report** di workspace native maupun YRF untuk petunjuk singkat. Buka atau tutup band di **Layer** dengan panah; memilih objek akan membuka band-nya.

1. Pilih **Buka laporan yang ada** untuk memilih folder laporan dan memindainya secara
   lokal. Pada **Buat laporan baru**, gunakan **Pilih folder laporan** untuk mengubah
   folder tujuan sebelum memilih template. Lokasi aktif ditampilkan dalam kolom **Folder laporan** yang bisa diedit.
2. Sidebar menampilkan file native `.report.json` dan `.yrf` dengan badge kecil serta path
   relatif. Pencarian dan **Muat ulang** bersifat lokal; scan tidak menulis file.
3. Workspace memiliki **Desain**, **Kode**, dan **Pratinjau**. Desain mendukung geser,
   delapan handle resize, snap 1 mm (toggle atau tahan Alt), drag/klik dari **Tambah** untuk teks,
   field, tabel, formulir, gambar, kotak, garis, grafik, barcode, watermark, tanggal cetak, terbilang, nomor halaman dan tanda tangan, plus properti, parameter dan band ulang.
4. Pilih objek lalu buka **Kode** untuk menuju entri JSON objek tersebut. Draf
   terakhir yang valid tetap tersedia jika JSON gagal divalidasi.
   Simpan bersifat eksplisit dan ditolak selama draf Kode belum diterapkan.
5. Urutan panel kanan selalu sama: **Transform**, **Isi dan data**, **Teks**, **Tampilan**,
   **Tata letak**, dan **Lanjutan**. **Teks** berisi preset gaya, font, ukuran, tebal, miring,
   garis bawah, coret, daftar, perataan, tinggi baris, jarak huruf, dan bungkus teks. Pilih
   beberapa objek dengan Shift/Ctrl/Cmd+klik untuk meratakan, mengelompokkan, menggeser, atau
   menghapusnya; satu kolom lalu mengubah semuanya, dan **Campuran** berarti nilainya berbeda.
   Tanpa pilihan, panel menampilkan halaman dan bagian yang dipilih.
   Panel kiri berisi **Layer**, **Tambah**, **File**, dan **Data**. File `.yrf` memakai susunan
   yang sama tanpa tab Data. Kontrol gayanya mengubah string `style` vendor dan memperbarui
   kanvas perkiraan; pilih **Simpan** jika sudah selesai.
   Edit tidak lagi meminta konfirmasi satu per satu: ubah apa pun, lalu **Simpan** untuk
   finalisasi (atau **Save & Build** untuk juga menjalankan `npm run build`). Undo/Redo
   berupa ikon (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z); **Tampilkan draft** dan **Buang draft** ada di **⋯**.
   Keluar saat ada draft memunculkan **Simpan & keluar**, **Buang & keluar**, atau **Tetap di project**.
   Panel samping bisa diubah lebarnya dan dilipat. Template baru **Pra-analisis kredit** dan **Memo persetujuan** menambahkan halaman
   ringkasan, header tabel dua tingkat, baris tersorot, narasi dan area tanda tangan. Di
   Layer gunakan ↑/↓ untuk mengubah urutan bagian dan **Pindah halaman sebelum** untuk
   memulai halaman baru. Header laporan punya satu tombol **Kembali ke beranda**.
6. `.yrf` dibuka di studio yang sama. Desain menampilkan perkiraan, dan perubahan
   di Kode divalidasi saat disimpan. **Urungkan** dan **Ulangi** di Desain berlaku
   untuk draft. **Simpan** memperbarui file yang dibuka setelah pemeriksaan hash.
7. Periksa peringatan format sebelum mengunduh hasil ekspor. Pilih **Tetap unduh**
   atau **Ganti format** setelah meninjau dampaknya. Ekspor tanpa peringatan
   langsung diunduh.

Di React Studio, pilih entri di **Perubahan** untuk membuka source. Untuk seleksi
kanvas yang ambigu, lihat **Kemungkinan lokasi source**. **Tutup tab, pertahankan
draft** menyimpan perubahan di draft proyek. **Buang draft** juga menghapus
snapshot pemulihan proyek.

Di Report Studio, Perataan dan Grup tersedia untuk pilihan dalam band yang sama;
pilih objek pada satu band agar posisi tidak bergeser keliru antarbagian halaman.

## Peta cepat workspace React dan laporan

```mermaid
flowchart LR
  H[Home] --> R[React UI/UX Tool]
  H --> S[Studio Laporan]
  R --> P[Pilih project dan analisis]
  P --> C[Pilih komponen di canvas]
  C --> I[Ubah gaya, props, atau event]
  I --> V[Review dan uji perubahan]
  S --> F[Pilih folder laporan]
  F --> L[Pilih laporan dari daftar]
  L --> D[Desain: pilih, drag, resize]
  D --> A[Tab Tambah: tambah objek]
  A --> O[Panel kanan: ubah nilai]
  O --> W[Simpan]
  W --> T[Periksa hasil dan data]
```

Kedua workspace memakai panel samping yang sama. **Tambah** di kiri berisi objek yang bisa
ditaruh, dan **Layer** berisi objek yang sudah ada. Kelompoknya bisa dilipat dan aplikasi
mengingat mana yang dilipat. Pilih objek pada kertas atau di Layer untuk mengubahnya di kanan.
**Kembali ke beranda** meminta keputusan jika ada perubahan belum disimpan.
Untuk `.yrf`, Desain menampilkan perkiraan. Gunakan **Urungkan** dan **Ulangi**
untuk mengelola draft. **Simpan** memperbarui file yang dibuka setelah pemeriksaan
hash. Periksa hasil cetak di WaiReport sebelum digunakan.

### YRF: melihat halaman dan mengedit beberapa objek

Report YRF terbuka dengan seluruh halaman terlihat. Gunakan **Pas halaman**, **Pas lebar**,
atau tombol zoom. Garis putus-putus oranye menandai batas kertas. **Tampilkan tersembunyi**
memunculkan objek dan bagian yang tidak dicetak WaiReport; tampilannya dibuat pudar.

Shift-klik beberapa objek atau buat kotak seleksi di sekelilingnya, lalu geser salah satu untuk
memindahkan semuanya, tarik gagang untuk mengubah ukurannya bersama, atau gunakan tombol perataan.
Objek yang dilindungi tetap di tempat dan jumlahnya tampil di status bar. Salin, tempel, duplikasi,
dan hapus berlaku untuk objek yang tata letaknya dikenali. Tombol panah menggeser pilihan sekitar 1 mm, atau 5 mm dengan
Shift. Pilih **Simpan** untuk menulis perubahan.

### YRF: gambar dan layout statis

Di Desain YRF, pilih band lalu **Gambar**. Pilih objek gambar dan gunakan
**Import gambar** (PNG, JPEG atau WebP, maksimal 2 MiB). Ubah ukuran di canvas
atau Geometri, lalu **Simpan**. **Layout tabel** dan **Layout form** menambah
objek terpisah sebagai susunan statis. Periksa hasilnya di WaiReport.

### Kolom dan baris tabel native

Pilih tabel native untuk mengatur kolom di panel kanan: field data, judul, lebar relatif, perataan dan format angka. Tambah atau hapus baris statis saat path binding kosong, atau isi path dataset untuk menggunakan sample data. Atur warna header dan garis, tebal garis, dan tinggi baris. Simpan, buka kembali, lalu periksa Preview dan warning PDF untuk nilai terpotong. Nilai persen memakai angka persen (13,5 ditulis 13.5 dan tampil 13,50%).


Untuk membuat total, pilih Field native dan isi dataset serta field seperti `lines.amount` pada **Buat total**. Pilih **Gunakan rumus total**, lalu Preview dengan sample data. Untuk group footer, `group.amount` memakai grup saat ini. Periksa hasil dan pembulatan dengan perhitungan independen.


Report native baru dimulai dengan A4 (210 × 297 mm); report yang sudah ada tetap menggunakan ukuran tersimpannya. Gunakan **Zoom in**, **Zoom out**, atau slider untuk mengubah tampilan layar. Aktifkan **Grid** dan **Penggaris** untuk merapikan; alat bantu tidak ikut dicetak. Pada YRF, penggaris menampilkan unit mentah yang belum terverifikasi. Pilih objek lalu atur **Latar** dan **Warna garis**; mengubah warna garis mengaktifkan garis yang terlihat. Periksa Preview dan PDF. Tampilan warna YRF masih perkiraan dan perlu diperiksa di WaiReport.


Untuk judul tabel bertingkat, isi **Grup judul (opsional)** dengan nama yang sama pada kolom yang bersebelahan. Gunakan **Ulangi judul tabel di setiap halaman** untuk halaman lanjutan. Pilih **Tambah bagian narasi** di Struktur untuk teks sederhana yang berlanjut antarhalaman; periksa hasilnya karena pembungkusan teks masih perkiraan. Untuk warna bersyarat, pilih teks atau field, isi kondisi seperti `invoice.total > 100` dan atur warna di **Gaya bersyarat**. Kondisi berlaku di Preview/PDF; periksa dengan sample data.


Untuk menandai baris tabel, pilih tabel dan atur **Baris tabel bersyarat**, misalnya `row.amount < 0`, serta warna teks atau isi. Gunakan **Tambah aturan baris** untuk kondisi lain. Periksa baris yang memenuhi dan tidak memenuhi kondisi; warna dari aturan terakhir yang cocok akan digunakan.

### Header bertingkat dan gabung sel tabel native

1. Pilih tabel dan atur kolomnya terlebih dahulu. Pada **Struktur tabel lanjutan**, pilih **Edit baris header**.
2. Isi judul serta jumlah kolom dan baris yang dicakup. Pilih **Tambah baris header** untuk tingkat berikutnya. Span harus mengisi seluruh grid; perbaiki pesan merah sebelum menyimpan. Header khusus menggantikan grup judul kolom.
3. Pada **Gabung sel isi**, pilih **Tambah gabungan**. Isi baris dan kolom awal (keduanya dimulai dari 1), serta jumlah baris dan kolom yang digabung. Nilai yang tampil berasal dari sel pertama; rentang gabungan tidak boleh bertumpuk.
4. Isi **Data contoh**, buka **Pratinjau**, dan periksa setiap halaman sebelum menyimpan atau ekspor. HTML menjaga gabungan beberapa baris tetap bersama jika muat di satu halaman. Jika tidak muat, sel ditampilkan terpisah. PDF dan format lain dapat menyederhanakan hasil dan menampilkan warning.

Di **Layer**, buka bagian untuk mengganti nama dan mengubah urutan layer objek di bagian tersebut. Pilih field data untuk memilih field dari sample data yang tersedia, atau isi binding path secara manual.

Daftar **Lapisan** untuk laporan native menampilkan objek pada bagian terpilih; objek
teratas berada paling depan. Pilih baris untuk memilih objek, cari berdasarkan tipe
atau ID, dan gunakan panah untuk memajukan/memundurkan objek atau membawanya ke
depan/belakang. Perubahan tetap draft sampai **Simpan** dan bisa di-Undo/Redo. Urutan
antarbagian belum dapat diubah melalui daftar ini.

Untuk gambar native, pilih **Penyesuaian gambar → cover** agar gambar memenuhi bingkainya. Atur **Posisi gambar horizontal (%)** dan **Posisi gambar vertikal (%)** dari 0 sampai 100 untuk memilih bagian yang terlihat; 50 berarti di tengah. Posisi yang sama digunakan di Design, Preview, dan PDF. Untuk gambar yang sudah diimpor, pilih **Potong gambar** dan tentukan area yang ingin
dipertahankan. **Terapkan potongan** mengganti gambar di draft dengan bingkai yang sama.
Gunakan **Undo** untuk memulihkan gambar semula.

### Parameter laporan

Pada sidebar laporan native, pilih **Tambah parameter**, isi nama seperti `customer`, pilih tipe, lalu isi nilai bawaan jika perlu. Pilih sebuah field dan gunakan `parameters.customer` sebagai binding path atau ekspresi. Untuk ekspresi, gunakan huruf, angka, dan underscore; awali nama dengan huruf atau underscore. Di **Data contoh**, ganti nilai bawaan dengan `{"parameters":{"customer":"Contoh nasabah"}}`; Preview dan PDF memakai nilai tersebut. Preview dan ekspor menampilkan warning jika nilai wajib kosong atau tipenya salah; proses tidak diblokir. Periksa warning dan nilainya sebelum ekspor.
