// Copyright (c) 2026 RA. MIT License.
import { Fragment } from "react";

type Workspace = "react" | "report" | "yrf";
/** Alternatives are separated by " / " and keys by "+". */
type Shortcut = [keys: string, en: string, id: string];

const SELECT: Shortcut = ["Shift+Click / Ctrl+Click", "Add or remove an object from the selection", "Tambah atau keluarkan objek dari pilihan"];
/** The keys that work the same in every editor. */
const SHARED: Shortcut[] = [
  ["Double-click / Ctrl+E", "Edit the text on the page. Enter finishes, Shift+Enter adds a line", "Edit teks langsung di halaman. Enter selesai, Shift+Enter baris baru"],
  ["Right-click", "Actions for the object", "Aksi untuk objek"],
  ["Alt+Drag", "Move or resize without snapping", "Geser atau ubah ukuran tanpa menempel ke garis bantu"],
  ["Shift+Drag", "Move along one axis", "Geser di satu arah saja"],
  ["Ctrl+C / Ctrl+V / Ctrl+D", "Copy, paste, duplicate", "Salin, tempel, duplikasi"],
  ["Delete / Backspace", "Delete the selected objects", "Hapus semua objek terpilih"],
  ["Ctrl+Z", "Undo", "Urungkan"],
  ["Ctrl+Shift+Z / Ctrl+Y", "Redo", "Ulangi"],
  ["Ctrl+S", "Save", "Simpan"],
  ["Space+Drag", "Move the canvas", "Geser canvas"],
  ["Ctrl+Scroll", "Zoom around the pointer; a pinch does the same", "Zoom di sekitar pointer; cubit juga bisa"],
  ["Shift+1 / Shift+0", "Fit the page, or 100%", "Pas halaman, atau 100%"],
  ["Tab", "After a click on the canvas: hide or show the side panels", "Setelah klik di canvas: sembunyikan atau tampilkan panel samping"],
  ["Arrow", "In a number field: change by one step, with Shift by ten. Enter applies, Esc restores", "Di kolom angka: ubah satu langkah, dengan Shift sepuluh. Enter menerapkan, Esc mengembalikan"],
];
const TOUCHED: Shortcut = ["Drag", "On an empty area: draw a selection box over objects", "Di area kosong: buat kotak seleksi di atas objek"];
const ALL: Shortcut = ["Ctrl+A", "Select the section, then the whole page", "Pilih satu bagian, lalu seluruh halaman"];
const ORDER: Shortcut = ["Ctrl+] / Ctrl+[", "Bring to front or send to back", "Pindahkan ke depan atau ke belakang"];
const CANCEL: Shortcut = ["Esc", "Cancel the drag or resize in progress", "Batalkan geser atau ubah ukuran yang sedang berjalan"];

export const SHORTCUTS: Record<Workspace, Shortcut[]> = {
  react: [
    SELECT,
    ["Drag", "On an empty area: draw a selection box around objects", "Di area kosong: buat kotak seleksi yang melingkupi objek"],
    ["Ctrl+A", "Select what is next to the selection, then one level up", "Pilih yang bersebelahan dengan pilihan, lalu satu tingkat di atasnya"],
    ["Arrow", "Move the selection 1 px", "Geser pilihan 1 px"],
    ["Ctrl+Arrow", "Move the selection 8 px", "Geser pilihan 8 px"],
    ["Ctrl+] / Ctrl+[", "Move one place later or earlier in source", "Pindahkan satu posisi setelah atau sebelumnya di source"],
    ...SHARED,
    ["Esc", "Cancel a drag, clear the selection or close a dialog", "Batalkan geseran, kosongkan pilihan, atau tutup dialog"],
    ["Ctrl+F", "In Code: find text. Enter goes to the next match, Shift+Enter to the previous one", "Di Code: cari teks. Enter ke hasil berikutnya, Shift+Enter ke sebelumnya"],
  ],
  report: [
    SELECT,
    TOUCHED,
    ALL,
    ["Arrow", "Move the selection 1 mm", "Geser pilihan 1 mm"],
    ["Shift+Arrow", "Move the selection 5 mm", "Geser pilihan 5 mm"],
    ["Alt+Arrow", "Change width or height by 1 mm; add Shift for 5 mm", "Ubah lebar atau tinggi 1 mm; tambah Shift untuk 5 mm"],
    ["Ctrl+G / Ctrl+Shift+G", "Group or ungroup", "Grup atau lepas grup"],
    ORDER,
    ...SHARED,
    CANCEL,
  ],
  yrf: [
    SELECT,
    TOUCHED,
    ALL,
    ["Arrow", "Move the selection about 1 mm", "Geser pilihan sekitar 1 mm"],
    ["Shift+Arrow", "Move the selection about 5 mm", "Geser pilihan sekitar 5 mm"],
    ORDER,
    ...SHARED,
    CANCEL,
  ],
};

const KEY_NAMES: Record<string, string> = { Arrow: "Panah", Click: "Klik", "Double-click": "Klik dua kali", Drag: "Tarik", "Right-click": "Klik kanan", Space: "Spasi" };

export default function Shortcuts({ workspace, language }: { workspace: Workspace; language: "en" | "id" }) {
  const name = (key: string) => key === "Ctrl" ? "Ctrl/⌘" : language === "id" ? KEY_NAMES[key] ?? key : key;
  return (
    <dl className="shortcut-list">
      {SHORTCUTS[workspace].map(([keys, en, id]) => (
        <div key={keys + en}>
          <dt>
            {keys.split(" / ").map((combination, index) => (
              <Fragment key={combination}>
                {index > 0 && " / "}
                <span>{combination.split("+").map((key, position) => (
                  <Fragment key={key}>{position > 0 && " + "}<kbd>{name(key)}</kbd></Fragment>
                ))}</span>
              </Fragment>
            ))}
          </dt>
          <dd>{language === "id" ? id : en}</dd>
        </div>
      ))}
    </dl>
  );
}
