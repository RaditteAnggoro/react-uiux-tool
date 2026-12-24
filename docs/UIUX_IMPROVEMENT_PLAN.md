# Analisa dan rencana peningkatan UI/UX

Tanggal: 23 Desember 2026. Status: **U1 sampai U4 selesai. U5 selesai kecuali** gambar di dalam baris (report) dan posisi tetap pada halaman.
Cakupan: editor React, Report Studio (`.report.json`), dan editor WaiReport (`.yrf`).

## 1. Ringkasan

- **Drag beberapa objek di report native gagal** setelah objek dipilih dengan Shift+klik.
  Pada audit, 0 dari 6 percobaan berhasil. Dengan satu aturan CSS, 6 dari 6 berhasil.
- **Panel kiri report native 5,5 kali tinggi layar.** Palette baru muncul setelah scroll
  sekitar 2.700 px, di bawah daftar template yang tidak lagi dibutuhkan saat mengedit.
- **Panel kanan belum disusun menurut pekerjaan.** Ukuran dan posisi, yang paling sering
  dipakai, berada di bawah empat checkbox kunci. Di React, warna dan ukuran harus diketik sebagai CSS.
- **Tiga editor punya tiga perilaku berbeda** untuk select, drag, align, dan keyboard.
- **Wrap text belum ada.** Opsi yang ada sekarang hanya mematikan pemenggalan baris, dan di
  PDF teks panjang tetap keluar dari kotaknya tanpa peringatan.

Urutan yang disarankan: perbaiki bug, rapikan panel, satukan interaksi, tambah palette,
lalu wrap text.

## 2. Keputusan dan batas

| Hal | Keputusan |
| --- | --- |
| Backup `.yrf` | Tidak dibuat. Save menimpa file yang dibuka setelah cek hash |
| Proses utama | Tetap: analisis hanya membaca → izin preview → draft → Save. Report: buka/buat → desain → Save/ekspor |
| Yang boleh berubah | Tata letak, urutan panel, cara memilih, drag, shortcut, dan teks UI |
| Pengaman yang tetap | Cek hash, atomic write, batas folder, token sesi, script vendor tidak dijalankan |

**Arti "native" di dokumen ini**, supaya tidak salah tafsir:

1. **Terasa seperti aplikasi desktop.** Mengikuti font, shortcut, menu konteks, dan kontrol
   bawaan Windows atau macOS.
2. **Format report native** (`.report.json`) mendapat dukungan penuh. `.yrf` mendapat
   perilaku yang sama sejauh format vendornya sudah terbukti mendukung.

## 3. Cara audit

Aplikasi hasil build dijalankan di Chrome dengan salinan sementara dari `fixtures/demo`, template
invoice, dan `minimal.yrf`. Ukuran layar 1440×900, ditambah 1920, 1280, dan 1024 px.
Angka di bawah berasal dari pengukuran tersebut, kecuali ditandai **(kode)**, yang berarti
hanya dibaca dari source.

Belum diuji: macOS, layar sentuh fisik, screen reader, project React besar, dan hasil cetak WaiReport.

## 4. Bug yang harus diperbaiki

### Prioritas tinggi

| ID | Masalah | Bukti | Penyebab dan perbaikan |
| --- | --- | --- | --- |
| U-01 | Report native: drag beberapa objek batal sendiri | Gagal 6/6; browser mengirim `dragstart` lalu `pointercancel` | Shift+klik ikut memblok teks, lalu browser memulai drag teks. Tambahkan `user-select: none` pada `.rs-el` di [report-studio.css](../studio/src/features/report-studio/report-studio.css), kecuali saat mengedit teks |
| U-02 | Jarak antar objek berubah ketika grup menyentuh tepi | Jarak 40 mm menjadi 13 mm lewat drag, 33 mm lewat tombol panah | Batas dihitung per objek. Hitung satu batas untuk seluruh pilihan di [ReportStudio.tsx](../studio/src/features/report-studio/ReportStudio.tsx) |
| U-03 | Objek bisa keluar dari kertas | Tepi kanan objek mencapai 226 mm pada kertas 210 mm | Posisi relatif terhadap margin, tetapi batasnya memakai lebar kertas penuh. Pakai lebar area isi |
| U-04 | Objek tampak pindah section, padahal tidak | Objek terlihat di section kedua, tetapi masih milik section pertama | Drop harus memindahkan kepemilikan ke section di bawah pointer, atau ditolak dengan alasan |
| U-05 | React: komponen masuk ke tempat yang salah | Dilepas di `help-card`, masuk ke `welcome-section` yang sedang dipilih | Handler `uiux:drop` di [App.tsx](../studio/src/App.tsx) mengganti target dengan objek terpilih. Pakai target di bawah pointer |
| U-06 | React: area seleksi ikut memilih seluruh halaman | Menyapu satu kartu memilih 6 objek, termasuk pembungkus halaman | [preview.ts](../src/server/preview.ts) memilih semua yang bersinggungan. Pilih hanya objek yang tercakup, tanpa induknya |
| U-07 | PDF: teks panjang tidak turun baris | Satu paragraf ditulis sebagai satu baris; daftar peringatan kosong | [pdf.ts](../src/reports/formats/pdf.ts) hanya memecah pada `\n`. HTML dan Desain sudah turun baris |

### Prioritas sedang

| ID | Masalah | Bukti |
| --- | --- | --- |
| U-08 | Ctrl+D hanya menggandakan satu dari beberapa objek terpilih | 2 dipilih, 1 salinan dibuat |
| U-09 | Salinan objek grup ikut masuk ke grup asal | Klik objek asli setelah duplikasi memilih 3 objek |
| U-10 | Ctrl+Z di kolom input membatalkan perubahan canvas | Posisi objek kembali saat mengetik di judul report |
| U-11 | React: area seleksi hampir tidak bisa dimulai | Hanya 8% area canvas yang memulainya; selebihnya memindahkan pembungkus |
| U-12 | React: beberapa objek tidak bisa dihapus sekaligus | Tombol dan shortcut dinonaktifkan **(kode)** |
| U-13 | `.yrf`: tombol panah tidak menggeser objek dan tidak ada area seleksi | Geseran 0 px; tidak ada kotak seleksi |
| U-21 | React: objek yang dikendalikan kode tetap bisa diseret, lalu kembali ke posisi awal setelah dilepas | Error baru muncul setelah drop. Jika satu objek terkunci, semua objek terpilih batal bergerak |
| U-14 | "Nothing to redo" tampil sebagai Error merah | Muncul saat Ctrl+Shift+Z tanpa riwayat |

### Cacat tampilan

| ID | Masalah |
| --- | --- |
| U-15 | Checkbox di panel kanan report terpisah jauh dari labelnya |
| U-16 | Pemilih warna tampil sebagai garis tipis, sehingga warnanya sulit dilihat |
| U-17 | Kolom pencarian React punya dua ikon kaca pembesar |
| U-18 | Judul "Styles" di panel Components terlempar ke kanan, panahnya di kiri |
| U-19 | "Back to home" dan "Exit" berdampingan dan menjalankan aksi yang sama |
| U-20 | Pada 1280 px, halaman report terpotong karena zoom awal selalu 100% |

## 5. Analisa panel kiri dan kanan

### Hasil ukur pada 1440×900

| Panel | Lebar | Tinggi isi ÷ area terlihat | Kontrol | Langsung terlihat |
| --- | --- | --- | --- | --- |
| Report native, kiri | 280 px | **5,5×** | 118 | 11 |
| Report native, kanan: teks | 290 px | 1,9× | 36 | 22 |
| Report native, kanan: field | 290 px | 2,3× | 40 | 20 |
| Report native, kanan: tabel | 290 px | **5,5×** | 79 | 25 |
| React, kanan: Props | 310 px | 2,6× | 27 | 11 |
| React, kanan: Style | 310 px | 1,3× | 14 | 12 |
| React, kanan: Layout | 310 px | **3,1×** | 37 | 18 |
| `.yrf`, kiri | 290 px | 1,2× | 20 | 17 |
| `.yrf`, kanan: textbox | 280 px | 1,4× | 25 | 18 |

### Panel kiri

| Masalah | Akibat | Perubahan |
| --- | --- | --- |
| Report native menumpuk 9 bagian: folder, template, daftar report, data, sisipan, layer, palette, parameter, struktur | Palette dan layer jauh dari jangkauan | Pisahkan menjadi tab; satu tab untuk satu pekerjaan |
| Template memakan sekitar 1.470 px saat report sudah terbuka | Ruang terpakai untuk hal yang sudah selesai | Pindahkan template ke dialog **Report baru** |
| Folder report selalu tampil di atas | Pengaturan yang jarang dipakai mendapat tempat terbaik | Pindahkan ke menu di tab **File** |
| Layer report hanya menampilkan section terpilih, dengan empat tombol panah per baris | Sulit melihat susunan; target kecil | Pohon section → objek dengan drag untuk mengurutkan |
| `.yrf` menaruh Layers di kanan, report native di kiri | Pengguna harus belajar dua kali | Layers selalu di kiri |
| React tidak punya pohon layer sebagai panel sendiri; pohon file bercampur dengan elemen | Sulit memilih elemen bertumpuk | Tab **Layer** terpisah dari **File** |

### Panel kanan

| Masalah | Akibat | Perubahan |
| --- | --- | --- |
| Empat checkbox kunci dan "Move to section" berada sebelum isi dan ukuran | Pekerjaan utama tertunda oleh opsi langka | Kunci menjadi ikon di baris nama objek |
| X, Y, W, H memakai dua baris dengan label di atas kolom | Boros tinggi | Satu blok Transform dengan label di dalam baris |
| React meminta pengguna memilih nama properti lalu mengetik nilai CSS | Pemilih warna: 0 di tab Style | Kontrol visual per properti; ketik CSS pindah ke **Lanjutan** |
| Tab Style dan Layout menampilkan empat bagian yang sama; Props dan Layout berbagi tiga bagian | Tidak jelas tempat mencari sesuatu | Setiap bagian hanya ada di satu tempat |
| Status "Editable" muncul sebagai badge lalu diulang di kotak, disusul penjelasan draft | Pada tab Props, isian pertama baru muncul sekitar 420 px dari atas panel | Tampilkan status hanya jika objek **terkunci**, lengkap dengan alasannya |
| Kolom tabel dibuka semua | Tabel 4 kolom menjadi 4.093 px | Daftar kolom ringkas; detail hanya untuk kolom terpilih |
| Beberapa objek dipilih: hanya align, preset, grup, hapus, dan pindah section | Warna atau ukuran font tidak bisa diubah sekaligus | Tampilkan properti yang sama; nilai berbeda ditulis **Campuran** |
| Tombol align berupa teks dalam 6 kotak | Lambat dikenali dan memakan tempat | Satu baris ikon dengan tooltip |
| Hapus menjadi tombol merah selebar panel | Aksi langka paling menonjol | Pindahkan ke menu objek dan tombol Delete |

Perilaku yang sudah baik dan harus dipertahankan: lebar panel bisa diubah dengan mouse dan keyboard,
ukurannya tersimpan, posisi scroll tidak hilang saat berpindah objek, dan tab React tetap terbuka.

## 6. Arah visual

Karakternya **alat kerja desktop yang padat dan tenang**. Yang menonjol adalah halaman yang diedit, bukan UI-nya.

### Penyebab tampilan sekarang terasa generik

- Aksen ungu dan turunannya dipakai untuk logo, tab, tombol, ikon, latar, dan seleksi sekaligus.
  Objek ungu yang dipilih hampir tidak terlihat bedanya.
- Hampir setiap kontrol dibungkus kotak bersudut bulat. Panel kiri report punya 106 elemen berbingkai.
- Ada ikon di dalam kotak ikon, badge, judul huruf besar, dan paragraf penjelas di banyak tempat.
- 77% teks UI report native dan 54% teks UI React lebih kecil dari 12 px.
- Tinggi kolom input di panel report native ada lima ukuran, dari 31 sampai 55 px.

### Aturan

| Pakai | Hindari |
| --- | --- |
| Abu-abu netral, satu aksen untuk seleksi, fokus, dan aksi utama | Gradien, glow, blur, latar ungu muda |
| Garis pemisah antar bagian | Kartu di dalam kartu |
| Radius 2–4 px | Pill dan sudut besar pada panel kerja |
| Ikon garis satu set, ukuran 16 px | Emoji, karakter Unicode sebagai ikon, ikon dalam kotak warna |
| Label pendek: "Simpan", "Rata kiri" | Paragraf yang menjelaskan fungsi yang sudah jelas |
| Tooltip berisi nama dan shortcut | Slogan dan teks pengisi |
| Kontrol HTML bawaan: `button`, `input`, `select`, `dialog` | Kontrol tiruan yang hilang dukungan keyboard-nya |

### Token

Nama variabel di [styles.css](../studio/src/styles.css) dipertahankan jika sudah ada, sehingga perubahan tetap kecil.

| Peran | Terang | Gelap | Kontras teks/ikon pada panel |
| --- | --- | --- | --- |
| Panel | `#F3F3F3` | `#2B2B2B` | – |
| Kolom input | `#FFFFFF` | `#1F1F1F` | – |
| Area di luar halaman | `#D6D6D6` | `#1A1A1A` | – |
| Teks | `#1F1F1F` | `#EDEDED` | 14,9 / 12,1 |
| Teks sekunder | `#5C5C5C` | `#B0B0B0` | 6,0 / 6,5 |
| Garis pemisah | `#D0D0D0` | `#404040` | dekoratif |
| Batas kontrol | `#8A8A8A` | `#7D7D7D` | 3,1 / 3,4 |
| Aksen dan seleksi | `#0B62C4` | `#5AA9FF` | 5,3 / 5,8 |
| Bahaya | `#B3261E` | `#FF8A80` | 5,9 / 6,2 |

- **Font:** `system-ui`, sehingga Windows memakai Segoe UI dan macOS memakai San Francisco. Angka memakai `tabular-nums`.
- **Ukuran teks:** 12 px untuk kontrol, 13 px untuk judul panel. Tidak ada teks UI di bawah 12 px.
- **Tinggi baris:** 28 px. Area klik minimum 24×24 px.
- **Jarak:** 4, 8, 12, dan 16 px.
- **Gerak:** paling lama 120 ms untuk buka/tutup, tanpa animasi saat drag, dan mengikuti `prefers-reduced-motion`.
- **Garis seleksi:** 1 px biru dengan garis luar putih, agar terlihat di atas warna apa pun. Label "✓ SELECTED"
  diganti nama objek yang kecil dan tidak menutupi isi.

## 7. Tata letak baru

Ketiga editor memakai kerangka yang sama:

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ ← Beranda │ nama file •   ↶ ↷  │ Desain  Kode  Pratinjau │ Ekspor  Simpan │ 40 px
├──────────────────────────────────────────────────────────────────────────┤
│ opsi alat/objek aktif: font, ukuran, B I U, align, warna, wrap            │ 36 px
├────┬───────────────┬─────────────────────────────────┬───────────────────┤
│ V  │ Layer  Tambah │                                 │ Nama objek   🔒 ⋯  │
│ T  │ File   Data   │                                 │ ▾ Transform       │
│ ▭  │───────────────│                                 │ ▾ Isi / Data      │
│ ╱  │ ▾ Header      │        halaman / canvas         │ ▾ Teks            │
│ 🖼 │    Logo       │                                 │ ▾ Tampilan        │
│ ✋ │    Judul      │                                 │ ▸ Lanjutan        │
│ 💧 │ ▾ Detail      │                                 │───────────────────│
│    │    Tabel      │                                 │ Warna   Swatch    │
├────┴───────────────┴─────────────────────────────────┴───────────────────┤
│ Halaman 1 · 2 objek dipilih · X 20 Y 35 mm      Masalah 1   − 85% +  Pas  │ 24 px
└──────────────────────────────────────────────────────────────────────────┘
 40 px     260 px                                            280 px
```

Simbol di gambar hanya penanda posisi. Implementasi memakai ikon SVG yang sudah ada gayanya di project.

Pada report native, bagian atas sekarang memakan 179 dari 900 px sebelum halaman terlihat.
Targetnya paling banyak 100 px.

### Panel kiri

| Tab | React | Report native | `.yrf` |
| --- | --- | --- | --- |
| **Layer** | Pohon JSX halaman aktif | Section → objek | Band → objek |
| **Tambah** | Komponen project, elemen dasar | Teks, field, gambar, tabel, bentuk, barcode, form | Objek yang didukung adapter |
| **File** | Pohon source | Daftar report dan folder | Daftar report dan folder |
| **Data** | – | Data contoh, parameter, dataset, report tertaut | Field yang dikenali |

- Editor membuka **Layer** secara bawaan. Pilihan tab disimpan per editor.
- Pencarian mengikuti tab aktif dan selalu berada di posisi yang sama.
- Baris layer menampilkan ikon jenis, nama yang bisa dibaca, status kunci, dan status sembunyi. ID teknis pindah ke tooltip.
- Klik kanan pada layer membuka menu yang sama dengan canvas.

### Panel kanan

Urutan bagian selalu sama. Bagian yang tidak relevan tidak ditampilkan.

| Urutan | Bagian | Isi |
| --- | --- | --- |
| 1 | Nama objek | Nama, jenis, kunci, sembunyikan, menu lainnya |
| 2 | Transform | X, Y, W, H, rotasi, kunci rasio |
| 3 | Isi / Data | Teks, binding, format, gambar, atau kolom tabel |
| 4 | Teks | Font, ukuran, tebal, align, spasi |
| 5 | Tampilan | Isi, garis, radius, opasitas |
| 6 | Tata letak | Wrap text; di React juga display, flex, dan spacing |
| 7 | Lanjutan | Kondisi, properti mentah, event, sumber style |

| Kondisi | Yang tampil |
| --- | --- |
| Tidak ada pilihan | Pengaturan halaman |
| Satu objek | Bagian 1–7 sesuai jenis |
| Beberapa objek | Align, distribusi, lalu properti yang sama; nilai berbeda ditulis **Campuran** |
| Objek terkunci | Nilai tetap bisa dibaca, disertai alasan dan cara membukanya |

Untuk React, enam tab sekarang menjadi tiga: **Desain** (bagian 1–6), **Props & Event**, dan
**Info** (sumber, data, aksesibilitas).

### Perilaku panel

- Bagian bisa dilipat dan statusnya diingat. Bagian 1–5 terbuka secara bawaan.
- **Tab** menyembunyikan kedua panel hanya jika fokus ada di canvas. Di panel, Tab tetap memindahkan fokus.
- Kolom angka menerima panah ±1, Shift+panah ±10, Enter untuk menerapkan, dan Esc untuk membatalkan.
- Perubahan langsung masuk draft. Tombol "Apply to draft" hanya untuk kode mentah.
- Lebar panel 220–420 px, disimpan bersama untuk ketiga editor.
- **1100–1279 px:** panel kiri menyusut menjadi deretan ikon. **Di bawah 1100 px:** satu panel tampil di atas canvas
  tanpa menyembunyikan canvas sepenuhnya.
- Zoom awal **Pas lebar**, dan pilihan terakhir diingat per file.

## 8. Palette bergaya Adobe

Panel menempel di sisi kanan, bisa dilipat dan diurutkan. Jendela melayang tidak dibuat pada tahap ini karena
mudah menutupi canvas dan menambah banyak keadaan yang harus diuji.

| Palette | React | Report native | `.yrf` |
| --- | --- | --- | --- |
| **Alat**: pilih, teks, kotak, garis, gambar, geser, pipet | Pilih, teks, geser, pipet | Semua | Sesuai adapter |
| **Warna**: kotak warna, HEX/RGB, opasitas, warna terakhir | Ya | Tanpa opasitas sampai PDF mendukung | Tanpa opasitas |
| **Swatch** | Dari variabel CSS project | Dari `styleTokens`; bentuk data warnanya perlu ditetapkan | Warna yang ada di file |
| **Karakter dan Paragraf** | Style yang diizinkan engine | Properti report | Deklarasi yang didukung |
| **Align dan Distribusi** | Dalam halaman | Terhadap pilihan, section, atau halaman | Sama |
| **Gaya**: simpan dan pakai ulang | Preset yang ada sekarang | Preset + gaya dokumen | Preset yang ada sekarang |
| **Komponen** | Komponen project | Potongan report tersimpan | – |

- Swatch dari token harus menyimpan **referensi** ke token jika sumbernya mendukung, bukan menyalin nilai HEX.
- Pipet memakai [EyeDropper API](https://developer.mozilla.org/en-US/docs/Web/API/EyeDropper_API). API ini belum
  tersedia di semua browser dan harus dipicu oleh klik, jadi tombolnya disembunyikan jika tidak didukung.

## 9. Interaksi

### Kemampuan sekarang dan target

| Kemampuan | React | Report native | `.yrf` | Target |
| --- | --- | --- | --- | --- |
| Drag beberapa objek | Ya | Gagal (U-01) | Ya | Semua |
| Area seleksi | Terbatas (U-06, U-11) | Ya | Tidak | Semua |
| Geser dengan panah | Ya | Ya | Tidak | Semua |
| Ubah ukuran di canvas | Tidak | Satu objek | Satu objek | Satu dan beberapa objek |
| Garis bantu saat drag | Tidak | Tidak | Tidak | Semua |
| Pilih semua, salin, tempel | Tidak | Tidak | Tidak | Semua |
| Menu klik kanan | Tidak | Tidak | Tidak | Semua |
| Distribusi jarak | Tidak | Tidak | Tidak | Semua |
| Edit teks dengan klik dua kali | Tidak | Ya | Lewat panel | Semua, jika teksnya aman diedit |

### Multi-seleksi

- **Klik** memilih satu objek. **Shift+klik** atau **Ctrl/⌘+klik** menambah atau mengurangi pilihan.
- **Drag dari area kosong** membuat area seleksi. Untuk React, latar pembungkus yang belum dipilih dianggap area kosong.
- Report memilih objek yang tersentuh. React memilih objek yang tercakup penuh, karena elemen React bersarang.
- Beberapa objek memakai **satu kotak bersama** dengan delapan handle. Ukuran semua objek berubah secara proporsional.
- Objek terkunci tetap bisa dipilih, tetapi tidak ikut bergerak. Kursor dan ikon kunci menunjukkannya **sebelum** drag,
  dan status bar menyebutkan jumlahnya.
- Klik pada grup memilih grup. Klik dua kali masuk ke isinya, Esc keluar satu tingkat.

### Drag and drop

```text
Diam → Ditekan → (bergerak ≥ 4 px) → Drag → Dilepas → Draft
                                      │
                                      └─ Esc, pointer batal, atau target tidak valid → posisi awal
```

- Garis bantu muncul saat tepi atau tengah objek sejajar dengan objek lain, margin, atau section. Label menunjukkan jaraknya.
- Alt menonaktifkan snap sementara. Shift mengunci arah.
- Target drop terlihat **sebelum** dilepas: garis sisip di React, sorotan section di report. Target yang ditolak
  menampilkan alasan di dekat pointer.
- Komponen React bisa disisipkan **sebelum, sesudah, atau di dalam** target. Engine sudah mendukung ketiganya di
  [patches.ts](../src/engine/patches.ts), tetapi UI hanya mengirim "di dalam".
- Satu drag menghasilkan satu langkah Undo.
- Memindahkan elemen React ke induk lain belum didukung engine. Fitur ini masuk fase terpisah dan dibatasi ke
  JSX statis dalam satu file.

### Shortcut

| Aksi | Windows | macOS |
| --- | --- | --- |
| Simpan | Ctrl+S | ⌘S |
| Undo / Redo | Ctrl+Z / Ctrl+Shift+Z atau Ctrl+Y | ⌘Z / ⇧⌘Z |
| Pilih semua di section atau halaman | Ctrl+A | ⌘A |
| Salin / Tempel / Gandakan | Ctrl+C / V / D | ⌘C / V / D |
| Grup / Lepas grup | Ctrl+G / Ctrl+Shift+G | ⌘G / ⇧⌘G |
| Ke depan / ke belakang | Ctrl+] / Ctrl+[ | ⌘] / ⌘[ |
| Geser canvas | Tahan Spasi | Tahan Spasi |
| Zoom | Ctrl+scroll | ⌘+scroll atau pinch |
| Pas halaman / 100% | Shift+1 / Shift+0 | Shift+1 / Shift+0 |

Ctrl+1, Ctrl+W, Ctrl+N, dan Ctrl+T tidak dipakai karena browser memakainya untuk tab dan jendela. Di macOS, ⌘[ dan ⌘]
juga dipakai browser untuk riwayat halaman, jadi keduanya harus diuji di Safari dan Chrome sebelum ditetapkan. Semua shortcut canvas
tidak aktif saat pengguna mengetik di input.

## 10. Wrap text

Acuannya menu Layout Options di Word. Nama properti baru: `props.textWrap`. Properti `props.wrap` yang ada tetap
berarti pemenggalan baris, sehingga report lama tidak berubah.

### Pemetaan

| Menu Word | Report native | React | Tahap |
| --- | --- | --- | --- |
| In Line with Text | `inline`: gambar mengikuti posisi dalam teks | `display: inline-block` | 3 |
| Square | `square`: teks mengalir di sekitar kotak objek | `float` + `shape-outside: margin-box` | 1 |
| Tight | `tight`: mengikuti kontur | `float` + `shape-outside` gambar atau polygon | 2 |
| Through | `through`: juga mengisi celah di dalam kontur | Tidak ada padanan CSS; nonaktif dengan alasan | 3 |
| Top and Bottom | `topBottom`: teks hanya di atas dan bawah objek | `display: block` + `clear: both` | 1 |
| Behind Text | `behind`: objek digambar sebelum teks | `position` + `z-index` | 1 |
| In Front of Text | `front`: perilaku sekarang dan nilai bawaan | `position` + `z-index` | 1 |
| Edit Wrap Points | `wrapPoints`: titik kontur bisa digeser | `polygon()` | 2 |
| Move with Text | Objek ditautkan ke teks | Perilaku alami elemen | 3 |
| Fix Position on Page | Posisi terhadap halaman, bukan section | `position: absolute` dalam induk | 3 |
| More Layout Options | Jarak atas/kanan/bawah/kiri dan sisi teks | `margin`, `shape-margin` | 1 |
| Set as Default Layout | Disimpan sebagai preferensi pengguna | Sama | 1 |

### Aturan report native

1. Yang dapat menggeser teks: gambar, kotak, chart, dan barcode. Yang mengalir: objek teks.
2. Aturan berlaku untuk objek dalam **section yang sama**. Tabel, teks yang berlanjut antar halaman, dan objek
   berotasi belum didukung pada tahap 1. Opsinya nonaktif dengan alasan.
3. Satu fungsi di `src/reports/core` menghitung baris: potong area setiap baris dengan kotak objek, lalu isi
   ruang yang tersisa dari kiri ke kanan.
4. Desain, HTML, dan PDF memakai **hasil baris yang sama**. Tanpa ini, pemenggalan di layar dan kertas akan berbeda.
5. Teks yang tidak muat menampilkan peringatan dan tidak dipotong diam-diam.

Properti ini opsional, sehingga skema report tetap v1. Validator perlu memeriksa nilai mode, jarak, dan jumlah titik.
Studio versi lama akan mengabaikan properti ini, jadi hasil tampilannya di sana berbeda.

Tahap 1 bergantung pada pilihan cara mengukur font di **F2** pada [roadmap](ROADMAP.md). PDF sekarang memakai ukuran
Helvetica, sedangkan layar memakai font report.

### Aturan React

- Engine belum mengizinkan `float`, `clear`, `shapeOutside`, `shapeMargin`, `zIndex`, dan `verticalAlign`. Tambahkan dengan
  validasi nilai.
- Satu pilihan menu menulis beberapa properti sebagai **satu** perubahan draft lewat `draft/edit-group`.
- `float` tidak berlaku pada anak langsung flex atau grid. Studio harus memeriksa induknya dan menjelaskan mengapa
  opsi tidak tersedia, bukan menulis CSS yang tidak berefek.
- `shape-outside` dari gambar memerlukan gambar yang bisa diakses lewat
  [CORS](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Shapes/From_images).

### Aturan `.yrf`

Belum ada bukti bahwa format vendor menyimpan mode wrap. Studio hanya menyediakan **depan** dan **belakang** lewat
urutan objek yang sudah didukung. Mode lain nonaktif dengan alasan. Jangan menambah properti vendor hasil tebakan.

## 11. Fase pengerjaan

Ukuran relatif: S kecil, M sedang, L besar.

| Fase | Hasil | Ukuran | Bergantung pada |
| --- | --- | --- | --- |
| **U1** Bug | U-01 sampai U-21, kecuali U-07 dan yang selesai bersama fase lain | M | – |
| **U2** Panel dan tampilan | Kerangka, panel kiri/kanan, token, zoom awal | L | U1 |
| **U3** Interaksi | Aturan seleksi dan drag yang sama, garis bantu, menu klik kanan, shortcut | L | U1 |
| **U4** Palette | Warna, swatch, karakter, align, gaya | M | U2 |
| **U5** Wrap text | U-07, lalu tahap 1, 2, dan 3 | L | F2 di roadmap untuk tahap 1 |

U2 dan U3 sama-sama mengubah `App.tsx` dan `ReportStudio.tsx`, jadi **jangan dikerjakan paralel**.
Fase ini memperluas F4 dan bersinggungan dengan F2 di roadmap, bukan menggantikannya.

### U1 — Bug

Kerjakan U-01 lebih dulu karena perbaikannya paling kecil. U-11 dan U-13 boleh pindah ke U3 karena memakai mesin
interaksi yang sama. U-15, U-16, dan U-20 boleh selesai di U2.

**Selesai jika** setiap bug punya tes yang gagal di kode lama dan lolos setelah perbaikan.

**Status:** selesai, kecuali U-07 (masuk U5). Area seleksi `.yrf` dari U-13 selesai bersama U3. Tesnya ada di
`tests/e2e/direct-manipulation.spec.ts`, `tests/canvas-geometry.test.ts`, dan `tests/engine.test.ts`.
Daftar shortcut ketiga editor ada di panduan pengguna bagian 11 dan di panduan dalam aplikasi.

### U2 — Panel dan tampilan

1. Ubah token dan ukuran teks di ketiga stylesheet.
2. Buat komponen bersama di `studio/src/ui/`: panel, tab, bagian lipat, baris properti, kolom angka, dan kolom warna.
3. Pindahkan report native, lalu `.yrf`, lalu React.

Bagian yang dipindah keluar dari `App.tsx` dan `ReportStudio.tsx` sambil dikerjakan. Tidak ada refactor besar tersendiri.

**Selesai jika:**

- Tab **Tambah** langsung menampilkan palette tanpa scroll pada 1440×900.
- Transform, isi, dan ukuran font objek teks terlihat tanpa scroll.
- Tidak ada teks UI di bawah 12 px atau target klik di bawah 24 px.
- Halaman report terlihat utuh lebarnya pada 1280 px.
- Tidak ada bagian yang tampil di dua tab.

**Status:** selesai. Komponen bersama ada di `studio/src/ui/`, dan tesnya di `tests/e2e/react-panels.spec.ts` serta
`tests/e2e/report-studio.spec.ts`. Tab pertama di panel kanan React bernama **Gaya**, karena **Design** sudah menjadi nama
mode canvas. Bagian 7 di atas juga memuat menu klik kanan, yang tetap dikerjakan di U3.

### U3 — Interaksi

1. Tulis fungsi geometri murni di `studio/src/canvas/`: batas, snap, align, distribusi, dan ubah ukuran bersama.
2. Pakai di report native, lalu `.yrf`. Script canvas React berjalan di iframe terpisah, jadi ia memakai aturan yang
   sama dengan adapter sendiri.
3. Tambahkan posisi sisip React dan menu klik kanan.

**Selesai jika** seluruh tabel kemampuan di bagian 9 tercapai, jarak dalam grup tidak pernah berubah saat digeser, dan satu
gerakan menjadi satu Undo.

**Status:** selesai untuk ketiga editor. Aturannya ada di `src/canvas/geometry.ts` dan dipakai juga oleh script canvas
React. Tesnya di `tests/canvas-geometry.test.ts`, `tests/e2e/canvas-interaction.spec.ts` (report native dan `.yrf`), dan
`tests/e2e/react-canvas.spec.ts`. Yang belum diperiksa: ⌘[ dan ⌘] di Safari. React tidak punya grup karena source JSX
tidak punya padanannya.

### U4 — Palette

**Selesai jika** mengganti font, warna, dan align pada 10 objek cukup satu langkah per properti dan satu Undo, serta
swatch token React menulis `var(--nama)`.

**Status:** selesai. Kodenya ada di `studio/src/ui/palettes.tsx`, `studio/src/ui/colors.ts`, dan
`studio/src/features/report-studio/saved-styles.ts`; tesnya di `tests/e2e/palettes.spec.ts` dan
`tests/reports/subreport.test.ts`. Karakter, Paragraf, dan Align tidak dibuat sebagai palette terpisah, karena bagian
**Teks** dan **Transform** di panel kanan sudah memuatnya. Report belum punya rujukan warna, jadi swatch report menyalin
nilai HEX.

### U5 — Wrap text

**Selesai jika** posisi awal setiap baris di Desain, HTML, dan PDF berselisih paling banyak 0,5 mm pada fixture wrap,
dan report lama menghasilkan output yang sama seperti sebelumnya, kecuali baris yang dulu keluar dari kotak.

**Status:** U-07, tahap 1, dan tahap 2 selesai. Dari tahap 3, `through` dan **Bergerak bersama** selesai. Pada fixture wrap
(65 baris), selisih awal baris terbesar 0,42 mm antara Desain dan HTML dan 0,46 mm antara Desain dan PDF. Dari 15
template, hanya `preAnalysis` dan `approvalMemo` yang PDF-nya berubah, yaitu paragraf yang dulu keluar halaman. Kodenya
ada di `src/reports/core/text-wrap.ts`; tesnya di `tests/reports/text-wrap.test.ts` dan `tests/e2e/wrap.spec.ts`.

**Belum dikerjakan:** `inline` di report, karena posisi objek harus ikut dihitung dari baris teks; dan **posisi tetap pada
halaman**, karena objek selalu milik satu section. `inline` tampil nonaktif dengan alasan. Di React, kontur sendiri
diketik sebagai `polygon()` dan belum punya titik yang bisa digeser.

## 12. Pengujian

Setiap fase menjalankan `npm run typecheck`, `npm test`, `npm run build`, dan tes Playwright terkait. Tambahan khusus:

| Area | Yang diuji |
| --- | --- |
| Drag | Shift+klik lalu drag **dengan pointer sungguhan**, di setiap tepi, pada zoom 50%, 100%, dan 160% |
| Seleksi | Objek bersarang, terkunci, grup, dan lintas section |
| Panel | 1920, 1440, 1280, dan 1024 px; tema terang dan gelap; bahasa EN dan ID |
| Keyboard | Semua aksi utama tanpa mouse; fokus selalu terlihat |
| Wrap | Objek di kiri, tengah, kanan; dua objek; teks yang tidak muat |
| Data | File tidak berubah sebelum Save; konflik hash tetap ditolak |

Perbarui panduan EN/ID, [batasan](../KNOWN_LIMITATIONS.md), [matriks kompatibilitas](../COMPATIBILITY_MATRIX.md), dan
[changelog](../CHANGELOG.md) saat perilaku berubah.

## 13. Risiko

| Risiko | Penanganan |
| --- | --- |
| Tata letak baru membuat tes Playwright lama gagal | Pertahankan nama aksesibel yang masih tepat; ubah tes bersama fiturnya |
| Pengguna lama kehilangan posisi menu | Catat perpindahan di changelog dan panduan |
| Wrap mengubah hasil cetak report lama | Mode bawaan tetap `front`; bandingkan output semua template |
| Style React berlaku di komponen yang dipakai bersama | Konfirmasi cakupan yang ada tetap dipakai |
| `.yrf` ditimpa tanpa backup | Sesuai keputusan. Hash, Undo sebelum Save, dan **Simpan salinan** tetap tersedia |

## 14. Keputusan yang perlu diambil

| Keputusan | Saran | Sebelum |
| --- | --- | --- |
| Ganti aksen ungu menjadi biru netral | Ya. Ungu tetap boleh dipakai di logo | U2 |
| Font untuk ukuran teks report | Diputuskan untuk U5: ukuran Helvetica dari PDF dipakai di ketiga tampilan. F2.0 bisa menggantinya nanti | U5 |
| Pindah elemen React antar induk | Kerjakan setelah U3, terbatas pada JSX statis dalam satu file | Akhir U3 |
