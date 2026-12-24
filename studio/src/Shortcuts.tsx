// Copyright (c) 2026 RA. MIT License.
import { Fragment } from "react";

type Workspace = "react" | "report" | "yrf";
/** Alternatives are separated by " / " and keys by "+". */
type Shortcut = [keys: string, en: string, id: string];

const SELECT: Shortcut[] = [
  ["Shift+Click / Ctrl+Click", "Add or remove an object from the selection", "Tambah atau keluarkan objek dari pilihan"],
];
const UNDO: Shortcut = ["Ctrl+Z", "Undo", "Urungkan"];
const REDO: Shortcut = ["Ctrl+Shift+Z / Ctrl+Y", "Redo", "Ulangi"];
const CANCEL: Shortcut = ["Esc", "Cancel the drag or resize in progress", "Batalkan geser atau ubah ukuran yang sedang berjalan"];
const TAB: Shortcut = ["Tab", "After a click on the canvas: hide or show the side panels", "Setelah klik di canvas: sembunyikan atau tampilkan panel samping"];
const NUMBER: Shortcut = ["Arrow", "In a number field: change by one step, with Shift by ten. Enter applies, Esc restores", "Di kolom angka: ubah satu langkah, dengan Shift sepuluh. Enter menerapkan, Esc mengembalikan"];
const DELETE: Shortcut = ["Delete / Backspace", "Delete the selected objects", "Hapus semua objek terpilih"];

export const SHORTCUTS: Record<Workspace, Shortcut[]> = {
  react: [
    ...SELECT,
    ["Drag", "On an empty area: draw a selection box around objects", "Di area kosong: buat kotak seleksi yang melingkupi objek"],
    ["Arrow", "Move the selection 1 px", "Geser pilihan 1 px"],
    ["Ctrl+Arrow", "Move the selection 8 px", "Geser pilihan 8 px"],
    DELETE,
    UNDO,
    REDO,
    TAB,
    NUMBER,
    ["Esc", "Cancel a drag, clear the selection or close a dialog", "Batalkan geseran, kosongkan pilihan, atau tutup dialog"],
    ["Ctrl+F", "In Code: find text. Enter goes to the next match, Shift+Enter to the previous one", "Di Code: cari teks. Enter ke hasil berikutnya, Shift+Enter ke sebelumnya"],
  ],
  report: [
    ...SELECT,
    ["Drag", "On an empty area: draw a selection box over objects", "Di area kosong: buat kotak seleksi di atas objek"],
    ["Arrow", "Move the selection 1 mm", "Geser pilihan 1 mm"],
    ["Shift+Arrow", "Move the selection 5 mm", "Geser pilihan 5 mm"],
    ["Alt+Arrow", "Change width or height by 1 mm; add Shift for 5 mm", "Ubah lebar atau tinggi 1 mm; tambah Shift untuk 5 mm"],
    ["Alt+Drag", "Move or resize without snapping to whole millimetres", "Geser atau ubah ukuran tanpa pembulatan ke milimeter penuh"],
    ["Double-click / Ctrl+E", "Edit the text on the page. Enter finishes, Shift+Enter adds a line", "Edit teks langsung di halaman. Enter selesai, Shift+Enter baris baru"],
    ["Ctrl+D", "Duplicate the selection", "Duplikasi pilihan"],
    DELETE,
    UNDO,
    REDO,
    ["Ctrl+S", "Save", "Simpan"],
    TAB,
    NUMBER,
    CANCEL,
  ],
  yrf: [
    ...SELECT,
    ["Arrow", "Move the selection about 1 mm", "Geser pilihan sekitar 1 mm"],
    ["Shift+Arrow", "Move the selection about 5 mm", "Geser pilihan sekitar 5 mm"],
    ["Double-click", "Go to the caption field of an editable object", "Buka kolom caption objek yang bisa diedit"],
    UNDO,
    ["Ctrl+Shift+Z", "Redo", "Ulangi"],
    TAB,
    NUMBER,
    CANCEL,
  ],
};

const KEY_NAMES: Record<string, string> = { Arrow: "Panah", Click: "Klik", "Double-click": "Klik dua kali", Drag: "Tarik" };

export default function Shortcuts({ workspace, language }: { workspace: Workspace; language: "en" | "id" }) {
  const name = (key: string) => key === "Ctrl" ? "Ctrl/⌘" : language === "id" ? KEY_NAMES[key] ?? key : key;
  return (
    <dl className="shortcut-list">
      {SHORTCUTS[workspace].map(([keys, en, id]) => (
        <div key={keys}>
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
