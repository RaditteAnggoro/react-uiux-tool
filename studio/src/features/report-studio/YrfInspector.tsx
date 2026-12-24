import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { inspectYrf, yrfPageLayout, yrfPageSize, type YrfInspection, type YrfObjectRef } from "../../../../src/reports/formats/yrf/inspect";
import {
  applyYrfChanges, copyYrfObjects, moveYrfObject, orderYrfObjects, parseYrfPath, pasteYrfObjects, removeYrfObjects, setYrfObjectScalar, valueAtPath,
  type CopiedYrfObject, type YrfChange,
} from "../../../../src/reports/formats/yrf/patch";
import { hasYrfScriptField } from "../../../../src/reports/formats/yrf/capabilities";
import "./yrf-inspector.css";
import ReportHelp from "./ReportHelp";
import CanvasRulers from "./CanvasRulers";
import {
  alignBoxes, clampOffset, distributeBoxes, DRAG_START_PX, groupOffsetRange, guidesFor, lockAxis, resizeFrame, scaleInto, smallestFrame,
  SNAP_PX, snapMove, snapResize, unionBox, type Box, type Guide, type Handle,
} from "../../canvas/geometry";
import { canvasText } from "./i18n";
import ReportDialog from "./ReportDialog";
import { revealJsonObject } from "./code-location";
import YrfProperties, { yrfCaption, yrfIcon } from "./YrfProperties";
import LayerTree from "../../ui/layer-tree";
import { Icon } from "../../ui/icons";
import { dragMarquee, rememberedZoom, rememberZoom, useCanvasTab, useCanvasView, useDrawing, type Drawn } from "../../ui/canvas";
import { ALIGN_TO, type AlignTo, type ArrangeAction } from "../../ui/arrange";
import { canvasAction, isTyping } from "../../ui/shortcuts";
import { heldObjects, holdObjects } from "../../ui/clipboard";
import { cssHex, rememberColor, type ColorTarget } from "../../ui/colors";
import { colorPalettes, PaletteDock, ToolStrip, useColorTarget, useToolEscape, type Tool } from "../../ui/palettes";
import { ContextMenu, isSelectionClick, type MenuEntry } from "../../ui/context-menu";
import { GuideLines, SelectionFrame } from "../../ui/canvas-overlay";
import { IconButton, PanelResizer, PanelTabs, PropertyRow, Section, usePanels, usePanelWidth, useStoredChoice } from "../../ui/panel";

const BarcodePreview = lazy(() => import("./BarcodePreview"));

const COLOR_KEYS = { text: "color", fill: "background-color", border: "border-color" } as const;

interface YrfInspectorProps {
  token: string;
  language: "en" | "id";
  onBack: () => void;
  onExit: () => void;
  initialPath?: string;
}

interface BrowseEntry {
  name: string;
  path: string;
  absolute: string;
  kind: "native" | "yrf";
  size: number;
}

interface BrowseResult {
  root: string;
  entries: BrowseEntry[];
  suggestions: Array<{ path: string }>;
}

interface OpenResult {
  file: string;
  hash: string;
  inspection: YrfInspection;
  source?: string;
}

function dedupeChanges<T extends { objectPath: string; field: string }>(list: T[]): T[] {
  const map = new Map<string, T>();
  for (const change of list) map.set(`${change.objectPath}.${change.field}`, change);
  return [...map.values()];
}

interface ChangeInput {
  objectPath: string;
  field: string;
  expected: string | number;
  value: string | number;
}

function geometryFields(object: YrfObjectRef, box: Box): Array<[string, number, number]> {
  const line = object.lineEndpoints;
  if (line) return [
    ["x1", line.x1, line.x1 <= line.x2 ? box.x : box.x + box.width],
    ["x2", line.x2, line.x1 <= line.x2 ? box.x + box.width : box.x],
    ["y1", line.y1, line.y1 <= line.y2 ? box.y : box.y + box.height],
    ["y2", line.y2, line.y1 <= line.y2 ? box.y + box.height : box.y],
  ];
  return [["left", object.box.x, box.x], ["top", object.box.y, box.y], ["width", object.box.width, box.width], ["height", object.box.height, box.height]];
}

/** WaiReport draws one typographic point as 3.97 report units, whatever the paper width. */
const UNITS_PER_POINT = 3.97;
const DEFAULT_FONT_UNITS = 39;
const TEXT_PADDING_UNITS = 4;
const ZOOM_MIN = 0.1;
const ZOOM_MAX = 3;
/** Space around the page, including the rulers and a possible scrollbar. */
const CANVAS_PADDING = 28;

/** Labels stay on one line and fields wrap, unless the style says otherwise. */
function textWrap(kind: string, declared: string | undefined): string {
  return (declared ? /nowrap/i.test(declared) : kind === "label") ? "nowrap" : "pre-wrap";
}

function LineStroke({ object, box, scale }: { object: YrfObjectRef; box: Box; scale: number }) {
  const line = object.lineEndpoints;
  const rises = !!line && (line.x2 - line.x1) * (line.y2 - line.y1) < 0;
  const width = box.width * scale, height = box.height * scale;
  return <svg className="yrf-line" width={Math.max(1, width)} height={Math.max(1, height)} aria-hidden="true">
    <line x1={0} y1={rises ? height : 0} x2={width} y2={rises ? 0 : height} />
  </svg>;
}

function fontUnits(declared: string | undefined): number {
  const size = parseFloat(declared ?? "");
  return Number.isFinite(size) && size > 0 ? size * UNITS_PER_POINT : DEFAULT_FONT_UNITS;
}

/** The smallest side a resize leaves, in report units. */
const MIN_SIZE = 2;
const bandPathOf = (objectPath: string) => objectPath.replace(/\.objects\[\d+\]$/, "");

function parseStyleDeclarations(raw: string | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!raw) return map;
  for (const part of raw.split(";")) {
    const separator = part.indexOf(":");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim().toLowerCase();
    const value = part.slice(separator + 1).trim();
    if (key && value) map[key] = value;
  }
  return map;
}

function serializeStyleDeclarations(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([key, value]) => `${key}: ${value}`)
    .join("; ");
}

function findObject(inspection: YrfInspection, path: string): YrfObjectRef | null {
  for (const band of [
    ...inspection.sideBands,
    ...inspection.pages.flatMap((page) => page.bands),
  ]) {
    const found = band.objects.find((object) => object.path === path);
    if (found) return found;
  }
  return null;
}

type ScalarEdit = [path: string, field: string, value: string | number | boolean];

const dict = {
  en: {
    title: "WaiReport (.yrf)",
    back: "Back to native reports",
    path: "YRF file path",
    open: "Open .yrf",
    create: "+ New .yrf",
    createTitle: "Create experimental .yrf",
    createHint:
      "The producer is inferred from three local samples. Verify the result with the licensed vendor renderer before business use.",
    createAck: "I understand this output is experimental and I will validate it.",
    template: "Template",
    createAction: "Create file",
    cancel: "Cancel",
    warnings: "Warnings",
    structure: "Structure",
    noObjects: "No objects",
    geometry: "Raw .yrf units, unverified",
    caption: "Caption",
    dataField: "Data field",
    selectHint: "Click an object on the page or in Structure to edit it. Drag to move; use the handles to resize.",
    noGeometry: "This object does not have editable left/top/width/height properties.",
    scriptProtected: "This object contains a vendor script and cannot be removed visually.",
    palette: "Palette",
    addLabel: "Text",
    addTextbox: "Field",
    addShape: "Box",
    addLine: "Line",
    addImage: "Image",
    addTable: "Table layout",
    addForm: "Form layout",
    importImage: "Import image",
    imageHint: "PNG, JPEG or WebP, up to 2 MiB. Stored in the YRF copy; check the result in WaiReport.",
    imageError: "Choose a PNG, JPEG or WebP image up to 2 MiB that fits within the report size limit.",
    layoutHint: "Table and form layouts add individual fields and lines. They do not configure repeating data.",
    paletteHint: "Drag onto a band or click to add to the selected band.",
    objectProperties: "Object properties",
    stylesGroup: "Styles",
    styleTitle: "Style",
    styleHeading: "Heading",
    styleBody: "Body",
    styleBold: "Bold",
    styleItalic: "Italic",
    styleUnderline: "Underline",
    styleCenter: "Center",
    styleMuted: "Muted",
    styleDanger: "Danger",
    styleSize: "Font size",
    styleColor: "Text colour",
    fillColor: "Fill color",
    borderColor: "Border color",
    grid: "Grid",
    ruler: "Ruler",
    rawUnits: "raw units",
    styleAlign: "Alignment",
    multiSelected: "{count} objects selected",
    multiSelectHint: "Shift-click to select several",
    fitPage: "Fit page",
    fitWidth: "Fit width",
    showHidden: "Show hidden ({count})",
    paperEnd: "End of paper",
    layers: "Layers",
    layersHint: "Topmost first; select a row to edit that object.",
    alignment: "Alignment",
    bringFront: "Bring to Front",
    sendBack: "Send to Back",
    moveLayerUp: "Up one layer",
    moveLayerDown: "Down one layer",
    alignLeft: "Align left",
    alignCenterH: "Center horizontally",
    alignRight: "Align right",
    alignTop: "Align top",
    alignMiddleV: "Center vertically",
    alignBottom: "Align bottom",
    alignQueued: "Alignment added to the draft; Save to apply",

    objectPropertiesHint: "Edit a value and leave the field to apply it to the draft.",
    removeObject: "Remove object",
    saveReport: "Save report",
    exit: "Exit",
    textGroup: "Text and data",
    shapeGroup: "Shapes",
    preview: "Preview change",
    saveCopy: "Save copy",
    saveOriginal: "Save",
    undoDraft: "Undo YRF draft change",
    redoDraft: "Redo YRF draft change",
    saveToOriginal: "Save original",
    resizeLeftPanel: "Resize .yrf structure panel",
    resizeRightPanel: "Resize .yrf properties panel",
    updatedOriginal: "Original updated",
    savedOriginal: "Saved original",
    saveOriginalLimited: "This save path supports scalar edits only.",
    saveDraftHint: "Write this draft to the opened original.",
    before: "Before",
    after: "After",
    saved: "Copy saved",
    created: "Created",
    readonlyNote:
      "Save updates the opened original after checking its hash. WaiReport rendering and creation remain experimental.",
    empty: "Choose a .yrf file to inspect. Nothing is executed.",
    experimental: "Experimental write",
    designApprox: "Design (approximate)",
    codeReadonly: "Code",
    codeLine: "Selected object · line {line}",
    unsavedTitle: "Unsaved YRF changes",
    unsavedHint: "Save to the opened file, discard the changes, or cancel.",
    discard: "Discard changes",
    codeHint: "Vendor source is displayed as text.",
    editSource: "Edit source",
    applySource: "Apply & save copy",
    sourceNote:
      "Save updates the opened file. Save copy creates a separate .edited file with the same validation.",
    folder: "Folder",
    noFiles: "No .yrf files in this folder.",
    chooseFolder: "Choose folder",
    manualPath: "Enter path manually",
    unsupported: "Protected format properties",
    localPage: "Design page",
    openLinkedYrf: "Open linked YRF",
    barcodeValueMissing: "Barcode value unavailable in Design",
    pageOverflow: "Sections exceed the paper height in this preview.",
    noChanges: "No changes to save",
    mixed: "Mixed",
    notSet: "Not set",
    swatchFile: "Colors used in this file.",
    wrapYrf: "a .yrf file has no known setting for this, so only the drawing order can be changed.",
    toolsPanel: "Report panel",
    tabLayers: "Layers",
    tabAdd: "Add",
    tabFiles: "Files",
    searchLayers: "Search layers",
    showObjects: "Show objects in",
    objectOrder: "Object order",
    transform: "Transform",
    contentAndData: "Content and data",
    textSection: "Text",
    appearance: "Appearance",
    advanced: "Advanced",
    page: "Page",
    stylePreset: "Style",
    chooseStyle: "Apply a style…",
    textLeft: "Left",
    textCenter: "Center",
    textRight: "Right",
    positionX: "Distance from the left",
    positionY: "Distance from the top of the band",
    width: "Width",
    height: "Height",
    widthShort: "W",
    heightShort: "H",
    files: "Files",
    unsaved: "Unsaved changes",
    toggleLeftPanel: "Toggle left panel",
    toggleRightPanel: "Toggle right panel",
    properties: "Properties",
    ...canvasText.en,
    alignObjects: "Align objects",
    sameBandRequired: "Tops and heights can only be aligned within one section.",
    lockedStay: "{count} selected stay in place (protected)",
  },
  id: {
    title: "WaiReport (.yrf)",
    back: "Kembali ke laporan native",
    path: "Path file YRF",
    open: "Buka .yrf",
    create: "+ .yrf baru",
    createTitle: "Buat .yrf eksperimental",
    createHint:
      "Producer ini diturunkan dari tiga sample lokal. Verifikasi hasilnya dengan renderer vendor berlisensi sebelum dipakai bisnis.",
    createAck: "Saya paham output ini eksperimental dan akan memverifikasinya.",
    template: "Template",
    createAction: "Buat file",
    cancel: "Batal",
    warnings: "Peringatan",
    structure: "Struktur",
    noObjects: "Tidak ada objek",
    geometry: "Satuan mentah .yrf, belum terverifikasi",
    caption: "Teks",
    dataField: "Field data",
    selectHint: "Klik objek pada halaman atau Struktur untuk mengedit. Tarik untuk memindahkan; tarik handle untuk mengubah ukuran.",
    noGeometry: "Objek ini tidak memiliki properti left/top/width/height yang dapat diedit.",
    scriptProtected: "Objek ini berisi skrip vendor dan tidak dapat dihapus secara visual.",
    palette: "Palet",
    addLabel: "Teks",
    addTextbox: "Field",
    addShape: "Kotak",
    addLine: "Garis",
    addImage: "Gambar",
    addTable: "Layout tabel",
    addForm: "Layout form",
    importImage: "Import gambar",
    imageHint: "PNG, JPEG atau WebP, maksimal 2 MiB. Gambar disimpan dalam salinan YRF; periksa hasilnya di WaiReport.",
    imageError: "Pilih gambar PNG, JPEG atau WebP maksimal 2 MiB yang tidak melebihi batas ukuran report.",
    layoutHint: "Layout tabel dan form menambahkan field dan garis terpisah. Data berulang belum dikonfigurasi.",
    paletteHint: "Tarik ke band atau klik untuk menambah ke band terpilih.",
    objectProperties: "Properti objek",
    stylesGroup: "Gaya",
    styleTitle: "Gaya",
    styleHeading: "Judul",
    styleBody: "Isi",
    styleBold: "Tebal",
    styleItalic: "Miring",
    styleUnderline: "Garis bawah",
    styleCenter: "Tengah",
    styleMuted: "Redup",
    styleDanger: "Bahaya",
    styleSize: "Ukuran font",
    styleColor: "Warna teks",
    fillColor: "Warna isi",
    borderColor: "Warna garis",
    grid: "Grid",
    ruler: "Penggaris",
    rawUnits: "unit mentah",
    styleAlign: "Perataan",
    multiSelected: "{count} objek dipilih",
    multiSelectHint: "Shift-klik untuk pilih beberapa",
    fitPage: "Pas halaman",
    fitWidth: "Pas lebar",
    showHidden: "Tampilkan tersembunyi ({count})",
    paperEnd: "Batas kertas",
    layers: "Lapisan",
    layersHint: "Paling atas lebih dulu; pilih baris untuk mengedit objek.",
    alignment: "Perataan",
    bringFront: "Bawa ke depan",
    sendBack: "Kirim ke belakang",
    moveLayerUp: "Naik satu lapisan",
    moveLayerDown: "Turun satu lapisan",
    alignLeft: "Rata kiri",
    alignCenterH: "Tengah horizontal",
    alignRight: "Rata kanan",
    alignTop: "Rata atas",
    alignMiddleV: "Tengah vertikal",
    alignBottom: "Rata bawah",
    alignQueued: "Perataan masuk ke draft; Simpan untuk menerapkan",

    objectPropertiesHint: "Ubah nilai lalu pindah dari kolom untuk menerapkannya ke draft.",
    removeObject: "Hapus objek",
    saveReport: "Simpan laporan",
    exit: "Keluar",
    textGroup: "Teks dan data",
    shapeGroup: "Bentuk",
    preview: "Pratinjau perubahan",
    saveCopy: "Simpan salinan",
    saveOriginal: "Simpan",
    undoDraft: "Urungkan perubahan draft YRF",
    redoDraft: "Ulangi perubahan draft YRF",
    saveToOriginal: "Simpan ke asli",
    resizeLeftPanel: "Ubah lebar panel struktur .yrf",
    resizeRightPanel: "Ubah lebar panel properti .yrf",
    updatedOriginal: "File asli diperbarui",
    savedOriginal: "File asli tersimpan",
    saveOriginalLimited: "Jalur simpan ini hanya mendukung edit nilai skalar.",
    saveDraftHint: "Tulis draft ini ke file asli yang dibuka.",
    before: "Sebelum",
    after: "Sesudah",
    saved: "Salinan tersimpan",
    created: "Dibuat",
    readonlyNote:
      "Simpan memperbarui file asli yang dibuka setelah pemeriksaan hash. Hasil render WaiReport dan pembuatan file masih eksperimental.",
    empty: "Pilih file .yrf untuk diperiksa. Tidak ada yang dieksekusi.",
    experimental: "Tulis eksperimental",
    designApprox: "Desain (perkiraan)",
    codeReadonly: "Kode",
    codeLine: "Objek terpilih · baris {line}",
    unsavedTitle: "Perubahan YRF belum disimpan",
    unsavedHint: "Simpan ke file yang dibuka, buang perubahan, atau batal.",
    discard: "Buang perubahan",
    codeHint: "Sumber vendor ditampilkan sebagai teks.",
    editSource: "Edit sumber",
    applySource: "Terapkan & simpan salinan",
    sourceNote:
      "Simpan memperbarui file yang dibuka. Simpan salinan membuat file .edited terpisah dengan validasi yang sama.",
    folder: "Folder",
    noFiles: "Tidak ada file .yrf di folder ini.",
    chooseFolder: "Pilih folder",
    manualPath: "Masukkan path manual",
    unsupported: "Properti format dilindungi",
    localPage: "Halaman desain",
    openLinkedYrf: "Buka YRF tertaut",
    barcodeValueMissing: "Nilai barcode belum tersedia di Desain",
    pageOverflow: "Bagian laporan melebihi tinggi kertas pada pratinjau ini.",
    noChanges: "Tidak ada perubahan untuk disimpan",
    mixed: "Campuran",
    notSet: "Belum diatur",
    swatchFile: "Warna yang dipakai di file ini.",
    wrapYrf: "file .yrf tidak punya pengaturan yang diketahui untuk ini, jadi hanya urutan gambarnya yang bisa diubah.",
    toolsPanel: "Panel laporan",
    tabLayers: "Layer",
    tabAdd: "Tambah",
    tabFiles: "File",
    searchLayers: "Cari layer",
    showObjects: "Tampilkan objek di",
    objectOrder: "Urutan objek",
    transform: "Transform",
    contentAndData: "Isi dan data",
    textSection: "Teks",
    appearance: "Tampilan",
    advanced: "Lanjutan",
    page: "Halaman",
    stylePreset: "Gaya",
    chooseStyle: "Terapkan gaya…",
    textLeft: "Kiri",
    textCenter: "Tengah",
    textRight: "Kanan",
    positionX: "Jarak dari kiri",
    positionY: "Jarak dari atas band",
    width: "Lebar",
    height: "Tinggi",
    widthShort: "L",
    heightShort: "T",
    files: "File",
    unsaved: "Perubahan belum disimpan",
    toggleLeftPanel: "Buka/tutup panel kiri",
    toggleRightPanel: "Buka/tutup panel kanan",
    properties: "Properti",
    ...canvasText.id,
    alignObjects: "Sejajarkan objek",
    sameBandRequired: "Posisi atas-bawah hanya bisa disejajarkan dalam satu bagian.",
    lockedStay: "{count} terpilih tetap di tempat (dilindungi)",
  },
} as const;
export type YrfText = Record<keyof (typeof dict)["en"], string>;


async function post<T>(token: string, path: string, body: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { "X-UIUX-Token": token } : {}) },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = new Error(typeof data.error === "string" ? data.error : `HTTP ${response.status}`);
    (error as Error & { code?: string }).code = typeof data.code === "string" ? data.code : undefined;
    throw error;
  }
  return data as T;
}

export default function YrfInspector({ token, language, onBack, onExit, initialPath }: YrfInspectorProps) {
  const tr = dict[language];
  const [filePath, setFilePath] = useState("");
  const [report, setReport] = useState<OpenResult | null>(null);
  const [zoomMode, setZoomMode] = useState<number | "page" | "width">("width");
  const [tool, setTool] = useState<Tool>("select");
  useToolEscape(tool, setTool);
  const [canvasElement, setCanvasElement] = useState<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!canvasElement) return;
    const measure = () => {
      // The border box does not change with a scrollbar, so fitting cannot oscillate.
      const { width, height } = canvasElement.getBoundingClientRect();
      if (width > 0 && height > 0) setCanvasSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvasElement);
    return () => observer.disconnect();
  }, [canvasElement]);
  const [showHidden, setShowHidden] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [showRuler, setShowRuler] = useState(false);
  const [selected, setSelected] = useState<YrfObjectRef | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const panels = usePanels();
  const [leftWidth, setLeftWidth] = usePanelWidth("left", 280);
  const [rightWidth, setRightWidth] = usePanelWidth("right", 290);
  const [leftTab, setLeftTab] = useStoredChoice("uiux-tab-yrf", ["layers", "add", "files"], "layers");
  const canvasTab = useCanvasTab(panels.toggleAll);
  const [pageIndex, setPageIndex] = useState(0);
  const [expandedBands, setExpandedBands] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!selected) {
      if (selectedPaths.length === 1) setSelectedPaths([]);
      return;
    }
    if (!selectedPaths.includes(selected.path)) setSelectedPaths([selected.path]);
  }, [selected, selectedPaths]);
  const [caption, setCaption] = useState("");
  const [dataField, setDataField] = useState("");
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const [geometry, setGeometry] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);
  const [createPath, setCreatePath] = useState("");
  const [createTemplate, setCreateTemplate] = useState("invoice");
  const [acknowledged, setAcknowledged] = useState(false);
  const [browse, setBrowse] = useState<BrowseResult | null>(null);
  const [browseError, setBrowseError] = useState("");
  const [panel, setPanel] = useState<"design" | "code">("design");
  const [codeDraft, setCodeDraft] = useState<string | null>(null);
  const [codeEditing, setCodeEditing] = useState(false);
  const codeArea = useRef<HTMLTextAreaElement>(null);
  const [codeLine, setCodeLine] = useState<number | null>(null);
  useLayoutEffect(() => {
    const path = selected?.path;
    setCodeLine(panel === "code" && path && codeArea.current ? revealJsonObject(codeArea.current, { path }) : null);
  }, [panel, report?.source, selected?.path]);
  const [codeError, setCodeError] = useState("");
  const [geometryChanges, setGeometryChanges] = useState<Record<string, Box>>({});
  const [draftChanges, setDraftChanges] = useState<Record<string, ChangeInput>>({});
  const [structuralDraft, setStructuralDraft] = useState<string | null>(null);
  const [history, setHistory] = useState<{ past: ReturnType<typeof snapshotDraft>[]; future: ReturnType<typeof snapshotDraft>[] }>({ past: [], future: [] });
  const editingDraftField = useRef<string | null>(null);
  const imageTarget = useRef({ file: "", path: "" });
  imageTarget.current = { file: report?.file ?? "", path: selected?.path ?? "" };
  const imageUpdate = useRef<(value: string) => void>(() => {});
  const [leaveAction, setLeaveAction] = useState<{ run: () => void } | null>(null);
  /** Set when a drag moved something, so the click that follows does not change the selection. */
  const movedByGesture = useRef(false);
  const gestureRef = useRef<{
    pointerId: number;
    handle: Handle | null;
    startX: number;
    startY: number;
    scale: number;
    /** Everything that is selected once the drag starts; `boxes` are the ones that can move. */
    paths: string[];
    boxes: Array<{ path: string; box: Box }>;
    bandPath: string;
    /** The shared frame in the pressed band when the press started. */
    frame: Box;
    targets: Box[];
    /** The draft changed at least once, even if the pointer later returned to the start. */
    touched: boolean;
    changed: boolean;
    before: ReturnType<typeof snapshotDraft>;
  } | null>(null);
  const [alignTo, setAlignTo] = useStoredChoice<AlignTo>("uiux-align-to", ALIGN_TO, "selection");
  const [guides, setGuides] = useState<{ bandPath: string; list: Guide[] } | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; paths: string[] } | null>(null);
  /** The object whose text is being edited on the page. */
  const [editing, setEditing] = useState<string | null>(null);
  const pasted = useRef({ value: null as unknown, count: 0 });
  const pageElement = useRef<HTMLDivElement>(null);

  function snapshotDraft() {
    return { report, selected, selectedPaths, caption, dataField, geometry, draftChanges, geometryChanges, structuralDraft };
  }

  const restoreDraft = (state: ReturnType<typeof snapshotDraft>) => {
    setReport(state.report);
    setSelected(state.selected);
    setSelectedPaths(state.selectedPaths);
    setCaption(state.caption);
    setDataField(state.dataField);
    setGeometry(state.geometry);
    setDraftChanges(state.draftChanges);
    setGeometryChanges(state.geometryChanges);
    setStructuralDraft(state.structuralDraft);
    setEditing(null);
    setError("");
    setMessage("");
  };
  const pushHistory = (before = snapshotDraft()) =>
    setHistory(current => ({ past: [...current.past, before].slice(-20), future: [] }));
  const resetHistory = () => {
    setHistory({ past: [], future: [] });
    editingDraftField.current = null;
  };
  const changeDraftField = (name: string, change: () => void) => {
    if (editingDraftField.current !== name) {
      pushHistory();
      editingDraftField.current = name;
    }
    change();
  };
  const finishDraftField = () => { editingDraftField.current = null; };
  const stepHistory = (redo: boolean) => {
    if (busy || panel !== "design" || gestureRef.current || leaveAction) return;
    const target = (redo ? history.future : history.past).at(-1);
    if (!target) return;
    const current = snapshotDraft();
    setHistory(redo
      ? { past: [...history.past, current], future: history.future.slice(0, -1) }
      : { past: history.past.slice(0, -1), future: [...history.future, current] });
    restoreDraft(target);
    finishDraftField();
  };

  const loadBrowse = async () => {
    try {
      const result = await fetch(`/api/reports/browse?format=yrf`, {
        headers: token ? { "X-UIUX-Token": token } : {},
      });
      if (!result.ok) throw new Error(`HTTP ${result.status}`);
      setBrowse((await result.json()) as BrowseResult);
      setBrowseError("");
    } catch {
      setBrowse(null);
    }
  };

  const chooseFolder = async () => {
    setBusy(true);
    try {
      const picked = await post<{ path: string }>(token, "pick-directory", {});
      if (picked.path) {
        await post(token, "reports/root", { path: picked.path });
        await loadBrowse();
      }
    } catch (caught) {
      setBrowseError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialPath) {
      setFilePath(initialPath);
      void open(initialPath);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const open = async (target = filePath.trim(), sibling?: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await post<OpenResult>(token, "reports/yrf/open", { path: target, sibling });
      resetHistory();
      setReport(result);
      setFilePath(result.file);
      setZoomMode(rememberedZoom(result.file) ?? "width");
      setLeftTab((current) => current === "files" ? "layers" : current);
      panels.revealCanvas();
      const firstPage = result.inspection.pages[0]?.bands ?? [];
      const printed = yrfPageLayout(result.inspection, 0).placements.filter(({ hidden }) => !hidden).map(({ band }) => band);
      const onPage = (object: YrfObjectRef) => object.editableCaption && object.visible;
      const firstBand = firstPage.find(band => printed.includes(band) && band.objects.some(onPage));
      const first = firstBand?.objects.find(onPage);
      setShowHidden(false);
      setSelectedPaths([]);
      setExpandedBands(firstBand ? new Set([firstBand.path]) : new Set());
      setSelected(first ?? null);
      setCaption(first?.caption ?? "");
      setDataField(first?.dataField ?? "");
      setGeometry({ left: first?.box.x ?? 0, top: first?.box.y ?? 0, width: first?.box.width ?? 0, height: first?.box.height ?? 0 });
      setCreating(false);
      setCodeDraft(null);
      setCodeEditing(false);
      setCodeError("");
      setDraftChanges({});
      setGeometryChanges({});
      setStructuralDraft(null);
    } catch (caught) {
      setError((caught as Error).message);
      if (!sibling) setReport(null);
    } finally {
      setBusy(false);
    }
  };

  const selectObject = (object: YrfObjectRef, additive = false) => {
    let nextPaths: string[];
    if (additive) {
      nextPaths = selectedPaths.includes(object.path)
        ? selectedPaths.filter((path) => path !== object.path)
        : [...selectedPaths, object.path];
      if (nextPaths.length === 0) nextPaths = [object.path];
    } else {
      nextPaths = [object.path];
    }
    if (selected && selected.path !== object.path) flushCurrentChanges();
    setSelectedPaths(nextPaths);
    if (additive && !nextPaths.includes(object.path)) return;
    if (selected?.path !== object.path) showObject(object);
  };

  /** Makes one object the primary one and shows its draft values in the panel. */
  const showObject = (target: YrfObjectRef | null) => {
    setSelected(target);
    setMessage("");
    if (!target) return;
    const value = (field: string, fallback: string | number) =>
      draftChanges[`${target.path}.${field}`]?.value ?? fallback;
    const box = draftBox(target);
    setCaption(String(value(target.textField ?? "caption", target.caption ?? "")));
    setDataField(String(value("dataField", target.dataField ?? "")));
    setGeometry({ left: Number(value("left", box.x)), top: Number(value("top", box.y)), width: Number(value("width", box.width)), height: Number(value("height", box.height)) });
  };

  const selectPaths = (paths: string[]) => {
    if (!report) return;
    flushCurrentChanges();
    setSelectedPaths(paths);
    if (!selected || !paths.includes(selected.path)) showObject(paths.length ? findObject(report.inspection, paths.at(-1)!) : null);
  };

  const draftBox = (object: YrfObjectRef): Box => {
    const current = geometryChanges[object.path] ?? object.box;
    const line = object.lineEndpoints;
    if (!line) return current;
    const value = (field: "x1" | "x2" | "y1" | "y2") => Number(draftChanges[`${object.path}.${field}`]?.value ?? line[field]);
    if (!["x1", "x2", "y1", "y2"].some((field) => draftChanges[`${object.path}.${field}`])) return current;
    const x1 = value("x1"), x2 = value("x2"), y1 = value("y1"), y2 = value("y2");
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
  };

  const pageLayout = report ? yrfPageLayout(report.inspection, pageIndex, {
    showHidden,
    boxOf: (object) => geometryChanges[object.path] ?? object.box,
  }) : null;
  const allBands = report ? yrfPageLayout(report.inspection, pageIndex, { showHidden: true }).placements : [];
  const bands = allBands.map(({ band }) => band);
  const selectedIsHidden = !!selected && (!selected.visible ||
    allBands.some(({ band, hidden }) => hidden && band.objects.some((object) => object.path === selected.path)));
  useEffect(() => {
    // Choosing a hidden object in Structure or Layers has to make it visible on the page.
    if (selectedIsHidden) setShowHidden(true);
  }, [selectedIsHidden, selected?.path]);
  useEffect(() => { setPageIndex(0); }, [report?.file]);

  const changes = useMemo(() => {
    if (!selected) return [];
    const list: Array<{ objectPath: string; field: string; expected: string | number; value: string | number }> = [];
    const textField = selected.textField;
    if (textField && (caption !== (selected.caption ?? "") || draftChanges[`${selected.path}.${textField}`])) {
      list.push({ objectPath: selected.path, field: textField, expected: selected.caption ?? "", value: caption });
    }
    if (selected.dataField !== null && (dataField !== selected.dataField || draftChanges[`${selected.path}.dataField`])) {
      list.push({ objectPath: selected.path, field: "dataField", expected: selected.dataField, value: dataField });
    }
    const box = { x: geometry.left, y: geometry.top, width: geometry.width, height: geometry.height };
    for (const [field, original, next] of selected.editableGeometry ? geometryFields(selected, box) : []) {
      if (Number.isFinite(next) && (next !== original || draftChanges[`${selected.path}.${field}`] || geometryChanges[selected.path])) {
        list.push({ objectPath: selected.path, field, expected: original, value: next });
      }
    }
    return list;
  }, [caption, dataField, geometry, selected, draftChanges, geometryChanges]);

  const geometryPatchChanges = useMemo(() => {
    if (!report) return [];
    const list: Array<{ objectPath: string; field: string; expected: number; value: number }> = [];
    for (const [path, box] of Object.entries(geometryChanges)) {
      const original = findObject(report.inspection, path);
      if (!original) continue;
      for (const [field, expected, value] of geometryFields(original, box)) {
        // Unchanged values stay in the list so they replace an older draft of the same field.
        list.push({ objectPath: path, field, expected, value });
      }
    }
    return list;
  }, [geometryChanges, report]);

  const pendingAll = useMemo(
    () => dedupeChanges([...Object.values(draftChanges), ...geometryPatchChanges, ...changes]).filter((change) => change.expected !== change.value),
    [draftChanges, geometryPatchChanges, changes],
  );

  const codeDirty = codeEditing && codeDraft !== report?.source;
  const dirty = pendingAll.length > 0 || codeDirty || structuralDraft !== null;

  const selectedObjects = useMemo(
    () =>
      report
        ? selectedPaths
            .map((path) => findObject(report.inspection, path))
            .filter((object): object is YrfObjectRef => object !== null)
        : [],
    [report, selectedPaths],
  );

  const movable = selectedObjects.filter((object) => object.editableGeometry);
  const removable = selectedObjects.length > 0 && selectedObjects.every((object) => object.supported && !object.hasScript);
  const selectedBands = [...new Set(selectedObjects.map((object) => bandPathOf(object.path)))];

  const currentBox = (object: YrfObjectRef): Box => object.path === selected?.path
    ? { x: geometry.left, y: geometry.top, width: geometry.width, height: geometry.height } : draftBox(object);
  const updateSelectedBoxes = (change: (box: Box) => Partial<Box>) => {
    const next = selectedObjects.filter((object) => object.editableGeometry)
      .map((object) => { const box = currentBox(object); return [object.path, { ...box, ...change(box) }] as const; });
    if (!next.length) return;
    pushHistory();
    finishDraftField();
    placeBoxes(next);
  };

  const placeBoxes = (next: Array<readonly [string, Box]>) => {
    setGeometryChanges((current) => ({ ...current, ...Object.fromEntries(next) }));
    const primary = next.find(([path]) => path === selected?.path)?.[1];
    if (primary) setGeometry({ left: primary.x, top: primary.y, width: primary.width, height: primary.height });
  };

  /** Protected objects count as a reference, but stay where they are. */
  const arrange = (action: ArrangeAction) => {
    const to = selectedObjects.length < 2 && alignTo === "selection" ? "section" : alignTo;
    const next: Array<readonly [string, Box]> = [];
    const sideways = "align" in action ? ["left", "centerH", "right"].includes(action.align) : action.distribute === "x";
    // Every band shares the same horizontal position; heights only compare inside one band.
    for (const group of to === "page" || to === "selection" && sideways ? [selectedObjects] : selectedBands.map((path) => selectedObjects.filter((object) => bandPathOf(object.path) === path))) {
      if (!group.length) continue;
      const boxes = group.map(currentBox);
      const height = allBands.find(({ band }) => band.path === bandPathOf(group[0]!.path))?.height ?? 0;
      const frame = to === "selection" ? undefined : { x: 0, y: 0, width: pageSize?.width ?? 0, height };
      const placed = "align" in action ? alignBoxes(boxes, action.align, frame) : distributeBoxes(boxes, action.distribute, frame);
      group.forEach((object, index) => {
        if (!object.editableGeometry) return;
        const box = placed[index]!, from = boxes[index]!;
        next.push([object.path, { ...from, x: Math.max(Math.min(0, from.x), Math.round(box.x)), y: Math.max(Math.min(0, from.y), Math.round(box.y)) }]);
      });
    }
    if (!next.length) return;
    pushHistory();
    finishDraftField();
    placeBoxes(next);
    setError("");
    setMessage("align" in action ? tr.alignQueued : "");
  };

  const styleOf = (object: YrfObjectRef) => parseStyleDeclarations(String(draftChanges[`${object.path}.style`]?.value ?? object.style ?? ""));
  const updateSelectedStyle = (updates: Record<string, string | null>) => {
    if (!selectedObjects.length || selectedObjects.some((object) => !object.supported || object.hasScript)) return;
    editObjects(selectedObjects.flatMap((object) => {
      const base = styleOf(object);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") delete base[key];
        else base[key] = value;
      }
      // WaiReport paints a label or field background only when backStyle is on.
      const fill = updates["background-color"] && !object.filled && (object.kind === "label" || object.kind === "textbox");
      return [[object.path, "style", serializeStyleDeclarations(base)], ...(fill ? [[object.path, "backStyle", "1"]] : [])] as ScalarEdit[];
    }));
  };

  const colorTargets: ColorTarget[] = selectedObjects.length ? (["text", "fill", "border"] as const).map((id) => {
    const values = selectedObjects.map((object) => styleOf(object)[COLOR_KEYS[id]]);
    return { id, value: values.every((value) => value === values[0]) ? values[0] : null, disabled: selectedObjects.some((object) => !object.supported || object.hasScript) };
  }) : [];
  const [colorTarget, setColorTarget] = useColorTarget(colorTargets);
  /** The colours this file already uses, the most common ones first. */
  const swatches = useMemo(() => {
    const counts = new Map<string, number>();
    const bands = report ? [...report.inspection.sideBands, ...report.inspection.pages.flatMap((page) => page.bands)] : [];
    for (const object of bands.flatMap((band) => band.objects)) {
      const style = styleOf(object);
      for (const key of Object.values(COLOR_KEYS)) {
        const hex = style[key] ? cssHex(style[key]) : null;
        if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
      }
    }
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 36).map(([color]) => ({ name: color.toUpperCase(), value: color, color }));
  }, [report?.inspection, draftChanges]);

  const scalarProperties = useMemo(() => {
    if (!selected || !report?.source) return [];
    try {
      const object = valueAtPath(JSON.parse((structuralDraft ?? report.source).replace(/^\uFEFF/, "")), parseYrfPath(selected.path));
      if (!object || typeof object !== "object" || Array.isArray(object)) return [];
      const skip = new Set(["type", "caption", "dataField", "left", "top", "width", "height", ...(selected.kind !== "AR.Barcode" ? ["text"] : []), ...(selected.kind === "image" ? ["data"] : [])]);
      return Object.entries(object).filter(([key, value]) => !skip.has(key) && !hasYrfScriptField(key) && /^[A-Za-z_$][\w$-]*$/.test(key) && (typeof value === "string" || typeof value === "number" || typeof value === "boolean")) as Array<[string, string | number | boolean]>;
    } catch { return []; }
  }, [selected, report, structuralDraft]);

  const flushCurrentChanges = () => {
    if (changes.length === 0) return;
    setDraftChanges((current) => {
      const next = { ...current };
      for (const change of changes) next[`${change.objectPath}.${change.field}`] = change;
      return next;
    });
  };

  const attemptLeave = (run: () => void) => {
    if (dirty) setLeaveAction({ run });
    else run();
  };

  const discardDrafts = () => {
    resetHistory();
    setDraftChanges({});
    setGeometryChanges({});
    if (structuralDraft && report?.source) {
      const original = inspectYrf(report.source, report.hash);
      if (original.inspection) setReport({ ...report, inspection: original.inspection });
      setSelected(null);
    }
    setStructuralDraft(null);
    setCodeEditing(false);
    setCodeDraft(null);
    setCodeError("");
    if (selected) {
      setCaption(selected.caption ?? "");
      setDataField(selected.dataField ?? "");
      setGeometry({ left: selected.box.x, top: selected.box.y, width: selected.box.width, height: selected.box.height });
    }
  };

  const saveSourceDraft = async (asCopy = false): Promise<boolean> => {
    if (!report?.source) return false;
    const base = codeEditing && codeDraft !== null ? codeDraft : structuralDraft ?? report.source;
    const patched = !codeEditing && pendingAll.length
      ? applyYrfChanges(base, pendingAll as YrfChange[])
      : { ok: true as const, text: base };
    if (!patched.ok) {
      const failure = "error" in patched ? patched.error : undefined;
      setMessage("");
      setError(failure || "Invalid YRF structure");
      return false;
    }
    setBusy(true);
    setError("");
    setCodeError("");
    setMessage("");
    try {
      const result = await post<{
        file: string;
        hash: string;
        source: string;
        inspection: YrfInspection;
      }>(token, asCopy ? "reports/yrf/source" : "reports/yrf/save-source", {
        path: report.file,
        expectedHash: report.hash,
        ...(asCopy ? { text: patched.text } : { source: patched.text, approved: true }),
      });
      resetHistory();
      setReport({
        file: result.file,
        hash: result.hash,
        inspection: result.inspection,
        source: result.source,
      });
      setFilePath(result.file);
      setStructuralDraft(null);
      setDraftChanges({});
      setGeometryChanges({});
      setCodeEditing(false);
      setCodeDraft(null);
      const nextSelected = selected && findObject(result.inspection, selected.path);
      setSelected(nextSelected);
      setSelectedPaths(nextSelected ? [nextSelected.path] : []);
      if (nextSelected) {
        setCaption(nextSelected.caption ?? "");
        setDataField(nextSelected.dataField ?? "");
        const { x, y, width, height } = nextSelected.box;
        setGeometry({ left: x, top: y, width, height });
      }
      setPanel("design");
      setMessage(`${asCopy ? tr.saved : tr.updatedOriginal}: ${result.file}`);
      return true;
    } catch (caught) {
      setError((caught as Error).message);
      if (codeEditing) setCodeError((caught as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async (): Promise<boolean> => {
    return saveSourceDraft();
  };

  /** The report with every pending value written into it. */
  const draftText = (): string => {
    const base = structuralDraft ?? report?.source ?? "";
    const patched = applyYrfChanges(base, pendingAll as YrfChange[]);
    if (pendingAll.length && !patched.ok) throw new Error(patched.error);
    return pendingAll.length && patched.ok ? patched.text : base;
  };
  /** One step that rewrites the draft. `paths` are the objects that are selected after it. */
  const changeStructure = (change: (text: string) => { text: string; paths: string[]; primary?: string }) => {
    if (!report?.source) return;
    try {
      const text = draftText(), next = change(text);
      if (next.text === text) return;
      const inspected = inspectYrf(next.text, report.hash);
      if (!inspected.inspection) throw new Error(inspected.error ?? "Invalid report");
      pushHistory();
      finishDraftField();
      setStructuralDraft(next.text);
      setReport({ ...report, inspection: inspected.inspection });
      setDraftChanges({});
      setGeometryChanges({});
      setError("");
      setMessage("");
      const primary = next.paths.length ? findObject(inspected.inspection, next.primary ?? next.paths.at(-1)!) : null;
      setSelected(primary);
      setSelectedPaths(next.paths);
      setCaption(primary?.caption ?? "");
      setDataField(primary?.dataField ?? "");
      setGeometry({ left: primary?.box.x ?? 0, top: primary?.box.y ?? 0, width: primary?.box.width ?? 0, height: primary?.box.height ?? 0 });
    } catch (caught) { setError((caught as Error).message); }
  };

  const addObject = (kind: "label" | "textbox" | "shape" | "line" | "image" | "table" | "form", bandPath?: string, position?: { x: number; y: number; size?: Drawn["size"] }) => {
    if (!report?.source) return;
    changeStructure((text) => {
      const target = bandPath ?? (selected ? bandPathOf(selected.path) : report.inspection.pages[pageIndex]?.bands[0]?.path);
      if (!target) throw new Error("No report band is available");
      const left = Math.max(0, Math.round(position?.x ?? 80)), top = Math.max(0, Math.round(position?.y ?? 40));
      const size = position?.size ? { width: Math.max(1, Math.round(position.size.width)), height: Math.max(1, Math.round(position.size.height)) } : null;
      // A line is level or upright, whichever way it was drawn further.
      const upright = !!size && size.height > size.width;
      const layout = kind === "table" ? [
        { type: "label", left, top, width: 250, height: 80, caption: "Column 1" },
        { type: "label", left: left + 250, top, width: 250, height: 80, caption: "Column 2" },
        { type: "textbox", left, top: top + 80, width: 250, height: 80, text: "", dataField: "" },
        { type: "textbox", left: left + 250, top: top + 80, width: 250, height: 80, text: "", dataField: "" },
        { type: "line", x1: left, y1: top + 80, x2: left + 500, y2: top + 80 },
      ] : kind === "form" ? [
        { type: "label", left, top, width: 200, height: 80, caption: "Field" },
        { type: "textbox", left: left + 210, top, width: 290, height: 80, text: "", dataField: "" },
      ] : [{ type: kind, ...(kind === "line" ? { x1: left, y1: top, x2: upright ? left : left + (size?.width ?? 500), y2: upright ? top + size.height : top } : { left, top, width: size?.width ?? 500, height: size?.height ?? (kind === "image" ? 300 : 100) }), ...(kind === "label" ? { caption: "Text" } : kind === "textbox" ? { text: "", dataField: "" } : kind === "image" ? { data: "" } : {}) }];
      const result = pasteYrfObjects(text, layout.map((object) => ({ bandPath: target, object: { ...object, name: object.type } })), 0);
      return { text: result.text, paths: result.objectPaths.slice(-1) };
    });
  };

  const drawObject = ({ band, x, y, size }: Drawn) => {
    const kind = ({ text: "label", rect: "shape", line: "line", image: "image" } as const)[tool as "text" | "rect" | "line" | "image"];
    setTool("select");
    canvasElement?.focus({ preventScroll: true });
    if (kind) addObject(kind, band, { x, y, size });
  };
  const applyColor = (color: string) => { if (colorTarget && !colorTarget.disabled) updateSelectedStyle({ [COLOR_KEYS[colorTarget.id]]: color }); };

  const setObjectProperty = (field: string, value: string | number | boolean) => {
    if (selected && !selected.hasScript && !hasYrfScriptField(field)) editObjects([[selected.path, field, value]]);
  };
  const editObjects = (edits: ScalarEdit[]) => {
    if (!selected) return;
    changeStructure((text) => ({
      text: edits.reduce((result, [path, field, value]) => setYrfObjectScalar(result, path, field, value), text),
      paths: selectedPaths, primary: selected.path,
    }));
  };
  imageUpdate.current = (value) => setObjectProperty("data", value);
  const importImage = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) { setError(tr.imageError); return; }
    const target = { ...imageTarget.current };
    const reader = new FileReader();
    reader.onload = () => {
      if (target.file !== imageTarget.current.file || target.path !== imageTarget.current.path) return;
      if (typeof reader.result !== "string" || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(reader.result)) { setError(tr.imageError); return; }
      imageUpdate.current(reader.result);
    };
    reader.onerror = () => setError(tr.imageError);
    reader.readAsDataURL(file);
  };

  /** Later objects are drawn over earlier ones. */
  const layerOf = (object: YrfObjectRef): "front" | "behind" | null => {
    const siblings = allBands.find(({ band }) => band.path === bandPathOf(object.path))?.band.objects ?? [], at = siblings.findIndex((item) => item.path === object.path), own = currentBox(object);
    const touching = siblings.map((item, index) => ({ index, box: currentBox(item) })).filter(({ index, box }) => index !== at &&
      box.x < own.x + own.width && box.x + box.width > own.x && box.y < own.y + own.height && box.y + box.height > own.y);
    if (touching.every(({ index }) => index < at)) return "front";
    return touching.every(({ index }) => index > at) ? "behind" : null;
  };
  const moveObjectLayer = (position: "front" | "back" | "up" | "down") => {
    if (!selected || !selectedPaths.length) return;
    changeStructure((text) => {
      if (position === "front" || position === "back") {
        const result = orderYrfObjects(text, selectedPaths, position);
        return { text: result.text, paths: result.objectPaths };
      }
      const result = moveYrfObject(text, selected.path, position);
      return { text: result.text, paths: [result.objectPath] };
    });
  };

  const removeSelected = () => {
    if (removable) changeStructure((text) => ({ text: removeYrfObjects(text, selectedPaths), paths: [] }));
  };

  const copySelected = (clipboard?: DataTransfer | null) => {
    if (!report?.source || !selectedPaths.length) return false;
    try {
      const copied = copyYrfObjects(draftText(), selectedPaths);
      if (!copied.length) return false;
      holdObjects("yrf", copied, clipboard);
      return true;
    } catch (caught) { setError((caught as Error).message); return false; }
  };
  const pasteCopies = (copies: CopiedYrfObject[], steps: number) => {
    const known = new Set(report?.inspection.pages.flatMap((page) => page.bands).concat(report.inspection.sideBands).map((band) => band.path));
    const together = copies.every((copy) => copy.bandPath === copies[0]!.bandPath);
    const current = selected ? bandPathOf(selected.path) : undefined;
    // Copies from one band go to the band in use. Copies from several bands return to their own.
    const target = together && current || (copies.every((copy) => known.has(copy.bandPath)) ? undefined : current ?? bands[0]?.path);
    changeStructure((text) => {
      const result = pasteYrfObjects(text, copies, steps * nudgeStep * 4, target);
      return { text: result.text, paths: result.objectPaths };
    });
  };
  const pasteSelected = (clipboard?: DataTransfer | null) => {
    const copied = heldObjects<CopiedYrfObject[]>("yrf", clipboard);
    if (!report || !copied) return false;
    // Repeated pastes step away from each other instead of piling up.
    pasted.current = { value: copied, count: pasted.current.value === copied ? pasted.current.count + 1 : 1 };
    pasteCopies(copied, pasted.current.count);
    return true;
  };
  const duplicateSelected = () => {
    if (removable) try { pasteCopies(copyYrfObjects(draftText(), selectedPaths), 1); } catch (caught) { setError((caught as Error).message); }
  };
  /** First everything in the current band, then everything on the page. */
  const selectAll = () => {
    const shown = (pageLayout?.placements ?? []).map(({ band }) => ({ path: band.path, objects: band.objects.filter((object) => object.visible || showHidden).map((object) => object.path) }));
    const inside = shown.find((band) => selected && band.path === bandPathOf(selected.path))?.objects ?? [];
    selectPaths(inside.length && !inside.every((path) => selectedPaths.includes(path)) ? inside : shown.flatMap((band) => band.objects));
  };
  const editText = (object: YrfObjectRef) => {
    if (!object.editableCaption || !object.supported || busy) return;
    if (selectedPaths.length !== 1 || selected?.path !== object.path) selectObject(object);
    setEditing(object.path);
  };

  const pageSize = report ? yrfPageSize(report.inspection) : null;
  // 100% is the printed size at 96 dpi.
  const fullScale = pageSize && pageSize.width > 0 ? pageSize.cssWidth / pageSize.width : 0.25;
  const fitTo = (mode: "page" | "width") => {
    if (!pageSize || !pageSize.width || !pageSize.height || !canvasSize.width) return 1;
    const across = (canvasSize.width - CANVAS_PADDING * 2 - 16) / (pageSize.width * fullScale);
    const down = (canvasSize.height - CANVAS_PADDING * 2) / (pageSize.height * fullScale);
    return Math.max(ZOOM_MIN, Math.min(1.5, mode === "width" ? across : Math.min(across, down)));
  };
  const zoom = typeof zoomMode === "number" ? zoomMode : fitTo(zoomMode);
  const scale = fullScale * zoom;
  const changeZoom = (value: number | "page" | "width") => {
    setZoomMode(value);
    if (report) rememberZoom(report.file, value);
  };
  const stepZoom = (direction: 1 | -1) => {
    const tenths = zoom * 10;
    const next = direction > 0 ? Math.floor(tenths + 1.001) : Math.ceil(tenths - 1.001);
    changeZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next / 10)));
  };

  useCanvasView(canvasElement, ".yrf-page", stepZoom, tool === "hand");
  useDrawing(canvasElement, tool !== "select" && tool !== "hand", {
    page: () => pageElement.current, bandSelector: ".yrf-band", bandKey: "band", scale, show: setMarquee, done: drawObject,
  });

  const visibleBoxes = (bandPath: string, except: string[]) => {
    const placement = allBands.find(({ band }) => band.path === bandPath);
    return [
      { x: 0, y: 0, width: pageSize?.width ?? 0, height: placement?.height ?? 0 },
      ...(placement?.band.objects ?? []).filter((object) => (object.visible || showHidden) && !except.includes(object.path)).map(currentBox),
    ];
  };
  const beginGesture = (object: YrfObjectRef, event: React.PointerEvent, handle: Handle | null = null) => {
    movedByGesture.current = false;
    if (!object.editableGeometry || !report || !event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    const paths = handle || selectedPaths.includes(object.path) ? selectedPaths : additive ? [...selectedPaths, object.path] : [object.path];
    // With a modifier the press may still become a click that removes the object from the selection.
    if (!handle && !additive && !selectedPaths.includes(object.path)) selectObject(object);
    const bandPath = bandPathOf(object.path);
    const boxes = paths.flatMap((path) => {
      const member = findObject(report.inspection, path);
      return member?.editableGeometry ? [{ path, box: currentBox(member) }] : [];
    });
    const own = boxes.filter(({ path }) => bandPathOf(path) === bandPath);
    gestureRef.current = {
      pointerId: event.pointerId, handle, startX: event.clientX, startY: event.clientY, scale, paths, bandPath,
      boxes: handle ? own : boxes,
      frame: unionBox(own.map(({ box }) => box)),
      targets: visibleBoxes(bandPath, paths),
      touched: false, changed: false, before: snapshotDraft(),
    };
    // The canceled press would leave the focus elsewhere, so Tab and the arrow keys would miss the canvas.
    canvasElement?.focus({ preventScroll: true });
  };

  /** A property that is still being typed belongs to the object that was selected before this press. */
  const leaveField = (event: React.PointerEvent<HTMLElement>) => {
    const active = window.document.activeElement;
    if (active instanceof HTMLElement && !event.currentTarget.contains(active)) flushSync(() => active.blur());
  };

  // About 1 mm, or 5 mm with Shift, like the native report canvas.
  const nudgeStep = Math.max(1, Math.round((report ? Math.round(report.inspection.paper.width / 1000) * 100 : 100) / 10));
  const onCanvasKeyDown = (event: React.KeyboardEvent) => {
    if (busy || gestureRef.current || isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") { if (!marquee) selectPaths([]); return; }
    if (event.key === "Delete" || event.key === "Backspace") {
      if (selectedPaths.length) event.preventDefault();
      removeSelected();
      return;
    }
    const direction = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key];
    if (!direction || !movable.length) return;
    event.preventDefault();
    const step = nudgeStep * (event.shiftKey ? 5 : 1);
    const boxes = movable.map(currentBox);
    const range = groupOffsetRange(boxes, { width: Infinity, height: Infinity });
    const dx = clampOffset(direction[0] * step, range.x), dy = clampOffset(direction[1] * step, range.y);
    if (!dx && !dy) return;
    // Holding a key down is one step in the history.
    if (!event.repeat) pushHistory();
    finishDraftField();
    placeBoxes(movable.map((object, index) => [object.path, { ...boxes[index]!, x: boxes[index]!.x + dx, y: boxes[index]!.y + dy }] as const));
  };

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId || !report || !gesture.scale) return;
      const { handle, frame, targets } = gesture;
      const pulledX = event.clientX - gesture.startX, pulledY = event.clientY - gesture.startY;
      if (!gesture.touched) {
        if (Math.hypot(pulledX, pulledY) < (handle ? 2 : DRAG_START_PX)) return;
        gesture.touched = true;
        if (gesture.paths.some((path) => !selectedPaths.includes(path))) selectPaths(gesture.paths);
      }
      // Alt places freely. Everything else lines up with neighbours that are close enough.
      const snap = SNAP_PX / gesture.scale;
      let next: Array<readonly [string, Box]>, shown: Box, snapped: Array<"x" | "y">;
      if (handle) {
        const raw = { dx: pulledX / gesture.scale, dy: pulledY / gesture.scale };
        const line = event.altKey ? { ...raw, snapped: [] } : snapResize(frame, handle, raw.dx, raw.dy, targets, snap);
        const limits = smallestFrame(gesture.boxes.map(({ box }) => box), frame, MIN_SIZE);
        shown = resizeFrame(frame, handle, Math.round(line.dx), Math.round(line.dy), { ...limits, left: 0, top: 0 });
        snapped = line.snapped;
        const wide = /[ew]/.test(handle), tall = /[ns]/.test(handle);
        next = gesture.boxes.map(({ path, box }) => {
          const scaled = gesture.boxes.length === 1 ? shown : scaleInto(box, frame, shown);
          const across = { x: Math.round(scaled.x), width: Math.round(scaled.x + scaled.width) - Math.round(scaled.x) };
          const down = { y: Math.round(scaled.y), height: Math.round(scaled.y + scaled.height) - Math.round(scaled.y) };
          return [path, { ...box, ...(wide && across), ...(tall && down) }] as const;
        });
      } else {
        const raw = lockAxis(pulledX / gesture.scale, pulledY / gesture.scale, event.shiftKey);
        const axes: Array<"x" | "y"> = !event.shiftKey ? ["x", "y"] : raw.dy ? ["y"] : ["x"];
        const line = event.altKey ? { ...raw, snapped: [] } : snapMove(frame, raw.dx, raw.dy, targets, snap, axes);
        // One offset for the whole selection keeps the spacing between its objects.
        const range = groupOffsetRange(gesture.boxes.map(({ box }) => box), { width: Infinity, height: Infinity });
        const dx = clampOffset(Math.round(line.dx), range.x), dy = clampOffset(Math.round(line.dy), range.y);
        shown = { ...frame, x: frame.x + dx, y: frame.y + dy };
        snapped = line.snapped;
        next = gesture.boxes.map(({ path, box }) => [path, { ...box, x: box.x + dx, y: box.y + dy }] as const);
      }
      gesture.changed = next.some(([, box], index) => {
        const from = gesture.boxes[index]!.box;
        return box.x !== from.x || box.y !== from.y || box.width !== from.width || box.height !== from.height;
      });
      setGuides({ bandPath: gesture.bandPath, list: guidesFor(shown, targets, snapped) });
      placeBoxes(next);
    };
    const up = (event: PointerEvent) => {
      const gesture = gestureRef.current;
      if (gesture?.pointerId !== event.pointerId) return;
      gestureRef.current = null;
      setGuides(null);
      if (!gesture.touched) return;
      // The browser sends the matching click in the same task, before this timer runs.
      movedByGesture.current = true;
      setTimeout(() => { movedByGesture.current = false; }, 0);
      if (gesture.changed) { pushHistory(gesture.before); finishDraftField(); }
      else restoreDraft(gesture.before);
    };
    const cancel = (event: KeyboardEvent | PointerEvent) => {
      if ("key" in event && event.key !== "Escape") return;
      const gesture = gestureRef.current;
      if (!gesture || ("pointerId" in event && gesture.pointerId !== event.pointerId)) return;
      gestureRef.current = null;
      setGuides(null);
      restoreDraft(gesture.before);
      if ("key" in event) event.stopPropagation();
    };
    const blocked = (event: Event) => isTyping(event.target) || panel !== "design" || !report || !!leaveAction || creating || busy || !!window.document.querySelector("dialog[open]");
    const shortcut = (event: KeyboardEvent) => {
      const action = canvasAction(event);
      if (!action || event.defaultPrevented) return;
      if (action === "save") {
        if (!report || leaveAction || creating || window.document.querySelector("dialog[open]")) return;
        event.preventDefault();
        if (dirty && !busy) void saveAll();
        return;
      }
      if (blocked(event) || gestureRef.current || action === "group" || action === "ungroup") return;
      event.preventDefault();
      if (action === "undo" || action === "redo") stepHistory(action === "redo");
      else if (action === "selectAll") selectAll();
      else if (action === "duplicate") duplicateSelected();
      else if (action === "front" || action === "back") moveObjectLayer(action);
      else if (action === "fit") changeZoom("page");
      else if (action === "actual") changeZoom(1);
      else if (selected && selectedPaths.length === 1) editText(selected);
    };
    const copy = (event: ClipboardEvent) => {
      // Text that is selected elsewhere in the window is what the user wants to copy.
      if (blocked(event) || window.getSelection()?.toString()) return;
      if (copySelected(event.clipboardData)) event.preventDefault();
    };
    const paste = (event: ClipboardEvent) => {
      if (!event.defaultPrevented && !blocked(event) && pasteSelected(event.clipboardData)) event.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", cancel, true);
    window.addEventListener("keydown", shortcut);
    window.addEventListener("copy", copy);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", cancel, true);
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("copy", copy);
      window.removeEventListener("paste", paste);
    };
  });

  const objectMenu = (paths: string[]): MenuEntry[] => {
    const only = paths.length === 1 ? selected : null;
    const guarded = selectedObjects.some((object) => object.hasScript) ? tr.scriptProtected : tr.unsupported;
    const paste: MenuEntry = { label: tr.menuPaste, keys: "Ctrl+V", disabled: !heldObjects("yrf"), run: () => { pasteSelected(); } };
    const all: MenuEntry = { label: tr.menuSelectAll, keys: "Ctrl+A", run: selectAll };
    if (!paths.length) return [paste, all, "-", { label: tr.menuFitPage, keys: "Shift+1", run: () => changeZoom("page") }, { label: "100%", keys: "Shift+0", run: () => changeZoom(1) }];
    return [
      ...(only?.editableCaption ? [{ label: tr.menuEditText, keys: "Ctrl+E", disabled: !only.supported, reason: guarded, run: () => editText(only) }, "-" as const] : []),
      { label: tr.menuCopy, keys: "Ctrl+C", disabled: !removable, reason: guarded, run: () => { copySelected(); } },
      paste,
      { label: tr.menuDuplicate, keys: "Ctrl+D", disabled: !removable, reason: guarded, run: duplicateSelected },
      "-",
      { label: tr.bringFront, keys: "Ctrl+]", disabled: !removable, reason: guarded, run: () => moveObjectLayer("front") },
      { label: tr.sendBack, keys: "Ctrl+[", disabled: !removable, reason: guarded, run: () => moveObjectLayer("back") },
      "-",
      { label: tr.menuDelete, keys: "Delete", danger: true, disabled: !removable, reason: guarded, run: removeSelected },
    ];
  };
  const openMenu = (event: React.MouseEvent, path?: string) => {
    if (!report || editing || busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (isSelectionClick(event)) return;
    const paths = !path ? [] : selectedPaths.includes(path) ? selectedPaths : [path];
    selectPaths(paths);
    setMenuAt({ x: event.clientX, y: event.clientY, paths });
  };

  const createFile = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ file: string; hash: string; source: string; inspection: YrfInspection; warnings: string[] }>(
        token,
        "reports/yrf/create",
        {
          templateId: createTemplate,
          locale: language === "id" ? "id-ID" : "en-US",
          file: createPath.trim(),
          acknowledge: acknowledged,
        },
      );
      resetHistory();
      setReport({ file: result.file, hash: result.hash, source: result.source,
        inspection: { ...result.inspection, warnings: [...new Set(result.warnings)] } });
      setFilePath(result.file);
      setSelected(null);
      setCreating(false);
      setMessage(`${tr.created}: ${result.file}`);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const inspection = report?.inspection;
  const paperWidth = pageSize?.width ?? 0, paperHeight = pageSize?.height ?? 0;
  const canvasHeight = Math.max(paperHeight, pageLayout?.height ?? 0);
  // Objects may start left of the paper; leave room so they stay reachable by scrolling.
  const overhang = Math.max(0, ...(pageLayout?.placements.flatMap(({ band }) => band.objects.map((object) => -(geometryChanges[object.path] ?? object.box).x)) ?? []));
  const rulerStep = inspection ? Math.max(1, Math.round(inspection.paper.width / 1000) * 100) : 100;
  useEffect(() => {
    const band = bands.find((item) => item.objects.some((object) => object.path === selected?.path));
    if (band) setExpandedBands((current) => current.has(band.path) ? current : new Set([...current, band.path]));
  }, [selected?.path, report?.file]);

  const leftTabs = ([["layers", tr.tabLayers, "layers"], ["add", tr.tabAdd, "add"], ["files", tr.tabFiles, "folder"]] as const)
    .filter(([id]) => inspection || id === "files").map(([id, label, icon]) => ({ id, label, icon }));
  const activeTab = inspection ? leftTab : "files";

  return (
    <div className="yrf">
      <header className="yrf-bar">
        <button className="yrf-ghost" onClick={() => attemptLeave(onBack)}>
          ← {tr.back}
        </button>
        <button className="yrf-ghost" onClick={() => attemptLeave(onExit)}>{tr.exit}</button>
        <strong>{tr.title}</strong>
        <ReportHelp language={language} yrf />
        <span className="yrf-file" title={report?.file}>
          {report?.file.split(/[\\/]/).pop()}{dirty && <span role="img" aria-label={tr.unsaved} title={tr.unsaved}> •</span>}
        </span>
        <IconButton icon="panel-left" label={tr.toggleLeftPanel} pressed={panels.left} onClick={() => panels.setLeft(!panels.left)} />
        <IconButton icon="panel-right" label={tr.toggleRightPanel} pressed={panels.right} onClick={() => panels.setRight(!panels.right)} />
        <div className="yrf-tabs">
          <button
            className={panel === "design" ? "on" : ""}
            onClick={() => {
              const showDesign = () => { setCodeEditing(false); setCodeDraft(null); setPanel("design"); };
              if (codeDirty) attemptLeave(showDesign);
              else showDesign();
            }}
          >
            {tr.designApprox}
          </button>
          <button className={panel === "code" ? "on" : ""} onClick={() => (pendingAll.length || structuralDraft) ? attemptLeave(() => setPanel("code")) : setPanel("code")}>
            {tr.codeReadonly}
          </button>
        </div>
        {inspection && panel === "design" && <>
          <IconButton icon="undo" label={tr.undoDraft} disabled={busy || history.past.length === 0} onClick={() => stepHistory(false)} />
          <IconButton icon="redo" label={tr.redoDraft} disabled={busy || history.future.length === 0} onClick={() => stepHistory(true)} />
        </>}
        {inspection && (
          <button className="yrf-primary" disabled={busy || !dirty} title={tr.saveDraftHint} onClick={() => void saveAll()}>
            {tr.saveOriginal}
          </button>
        )}
      </header>
      {(error || message) && <div className="yrf-alerts">
        {error && !creating && <div className="yrf-alert bad">{error}</div>}
        {message && <div className="yrf-alert ok">{message}</div>}
      </div>}

      {inspection && panel === "code" ? (
        <div className="yrf-code">
          <div className="yrf-code-head">
            <span>{tr.codeHint} {codeLine !== null && <strong>{tr.codeLine.replace("{line}", String(codeLine))}</strong>}</span>
            <div className="yrf-actions">
              {!codeEditing ? (
                <button
                  className="yrf-primary"
                  onClick={() => {
                    setCodeDraft(report?.source ?? "");
                    setCodeEditing(true);
                    setCodeError("");
                  }}
                >
                  {tr.editSource}
                </button>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setCodeEditing(false);
                      setCodeDraft(null);
                      setCodeError("");
                    }}
                  >
                    {tr.cancel}
                  </button>
                  <button
                    className="yrf-primary"
                    disabled={busy || codeDraft === null || codeDraft === report?.source}
                    onClick={() => void saveSourceDraft(true)}
                  >
                    {tr.saveCopy}
                  </button>
                </>
              )}
            </div>
          </div>
          <textarea
            className="yrf-code-area"
            ref={codeArea}
            wrap="off"
            readOnly={!codeEditing}
            spellCheck={false}
            value={codeDraft ?? report?.source ?? ""}
            aria-label={tr.codeReadonly}
            onChange={(event) => {
              setCodeDraft(event.target.value);
              setCodeLine(null);
            }}
          />
          {codeError && <p className="yrf-hint" style={{ color: "var(--error)" }}>{codeError}</p>}
          <p className="yrf-hint">{tr.sourceNote}</p>
        </div>
      ) : (
        <div className={`ui-frame ${panels.left ? "left-open" : ""}`}
          style={{ ["--ui-left" as string]: `${leftWidth}px`, ["--ui-right" as string]: `${rightWidth}px` }}>
          <aside className={`ui-panel left yrf-left ${panels.left ? "" : "folded"}`}>
            <PanelTabs label={tr.toolsPanel} folded={!panels.left} value={activeTab} tabs={leftTabs}
              onChange={(id) => { setLeftTab(id); panels.setLeft(true); }} />
            {panels.left && <div className="ui-panel-body" role="tabpanel" aria-label={leftTabs.find(({ id }) => id === activeTab)?.label}>
              {activeTab === "files" && <Section id="yrf-files" title={tr.files}>
                <PropertyRow label={tr.path}><input placeholder="/path/to/report.yrf" value={filePath} onChange={(event) => setFilePath(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter" && filePath.trim() && !busy) attemptLeave(() => void open()); }} /></PropertyRow>
                <div className="ui-buttons yrf-file-actions">
                  <button type="button" className="ui-button" disabled={busy || !filePath.trim()} onClick={() => attemptLeave(() => void open())}>{tr.open}</button>
                  <button type="button" className="ui-button" disabled={busy} onClick={() => void chooseFolder()}>{tr.chooseFolder}</button>
                  <button type="button" className="ui-button" onClick={() => { setError(""); setCreating(true); }}>{tr.create}</button>
                </div>
                {browseError && <p className="ui-hint">{browseError}</p>}
                {browse && <>
                  <p className="ui-hint">{tr.folder}: {browse.root}</p>
                  {browse.entries.length === 0 ? <p className="ui-hint">{tr.noFiles}</p> : <ul className="ui-tree yrf-files">
                    {browse.entries.map((entry) => <li key={entry.absolute}><div className="ui-tree-row">
                      <button type="button" className="ui-tree-name" title={entry.absolute} aria-current={entry.absolute === report?.file || undefined}
                        onClick={() => attemptLeave(() => void open(entry.absolute))}><Icon name="file" size={15} /><span>{entry.path}</span></button>
                    </div></li>)}
                  </ul>}
                </>}
              </Section>}
              {activeTab === "add" && <>
                {([
                  ["yrf-text", tr.textGroup, [["label", tr.addLabel, "text"], ["textbox", tr.addTextbox, "text-input"], ["table", tr.addTable, "table"], ["form", tr.addForm, "form"]]],
                  ["yrf-shape", tr.shapeGroup, [["shape", tr.addShape, "box"], ["line", tr.addLine, "line"], ["image", tr.addImage, "assets"]]],
                ] as const).map(([id, group, items]) => <Section id={`add-${id}`} key={id} title={group}>
                  <div className="ui-palette yrf-palette">
                    {items.map(([kind, label, icon]) => <button type="button" key={kind} draggable onClick={() => addObject(kind)}
                      onDragStart={(event) => { event.dataTransfer.setData("application/x-yrf-object", kind); event.dataTransfer.effectAllowed = "copy"; }}>
                      <Icon name={icon} size={16} /><span>{label}</span></button>)}
                  </div>
                </Section>)}
                <p className="ui-hint rs-palette-note">{tr.paletteHint} {tr.layoutHint}</p>
              </>}
              {activeTab === "layers" && inspection && <>
                {inspection.warnings.length > 0 && <Section id="yrf-warnings" title={`${tr.warnings} (${inspection.warnings.length})`}>
                  <ul className="yrf-warnings">{inspection.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </Section>}
                <LayerTree searchLabel={tr.searchLayers} toggleLabel={tr.showObjects} selected={selectedPaths} expanded={expandedBands}
                  onExpand={(path, isOpen) => setExpandedBands((current) => {
                    const next = new Set(current);
                    if (isOpen) next.add(path); else next.delete(path);
                    return next;
                  })}
                  onMenu={(event, path) => openMenu(event, path)}
                  onSelect={(path, _band, additive) => { const object = findObject(inspection, path); if (object) selectObject(object, additive); }}
                  groups={bands.map((band) => ({ id: band.path, name: band.type, meta: String(band.objects.length),
                    items: band.objects.slice().reverse().map((object) => ({ id: object.path, icon: yrfIcon(object), caption: yrfCaption(object),
                      title: `${object.kind} · ${object.name || object.path.split(".").pop()}`, locked: !object.supported || object.hasScript, hidden: !object.visible })) }))}
                  tools={<div className="ui-buttons" role="group" aria-label={tr.objectOrder}>
                    {([["front", tr.bringFront, "to-front"], ["up", tr.moveLayerUp, "forward"], ["down", tr.moveLayerDown, "backward"], ["back", tr.sendBack, "to-back"]] as const).map(([position, label, icon]) =>
                      <IconButton key={position} icon={icon} label={label} disabled={!removable || selectedPaths.length > 1 && (position === "up" || position === "down")} onClick={() => moveObjectLayer(position)} />)}
                  </div>} />
              </>}
            </div>}
          </aside>
          {panels.left && <PanelResizer side="left" label={tr.resizeLeftPanel} width={leftWidth} onResize={setLeftWidth} />}

          <main className="ui-canvas yrf-canvas-wrap">
          {!inspection ? <div className="yrf-empty"><h2>{tr.title}</h2><p>{tr.empty}</p><p className="yrf-hint">{tr.readonlyNote}</p></div> : <>
            <ToolStrip word={(key) => tr[key]} tools={["select", "text", "rect", "line", "image", "hand"]} value={tool} onChange={setTool} onColor={(color) => { rememberColor(color); applyColor(color); }} />
            <div className="yrf-view-controls">
              <button type="button" className="yrf-ghost" aria-label="Zoom out" disabled={zoom <= ZOOM_MIN} onClick={() => stepZoom(-1)}>−</button>
              <span className="yrf-zoom-value">{Math.round(zoom * 100)}%</span>
              <button type="button" className="yrf-ghost" aria-label="Zoom in" disabled={zoom >= ZOOM_MAX} onClick={() => stepZoom(1)}>+</button>
              <button type="button" className="yrf-ghost" aria-pressed={zoomMode === "page"} onClick={() => changeZoom("page")}>{tr.fitPage}</button>
              <button type="button" className="yrf-ghost" aria-pressed={zoomMode === "width"} onClick={() => changeZoom("width")}>{tr.fitWidth}</button>
              <button type="button" className="yrf-ghost" aria-pressed={showGrid} onClick={() => setShowGrid((value) => !value)}>{tr.grid}</button>
              <button type="button" className="yrf-ghost" aria-pressed={showRuler} onClick={() => setShowRuler((value) => !value)}>{tr.ruler}</button>
              {!!pageLayout?.hiddenCount && <button type="button" className="yrf-ghost" aria-pressed={showHidden} onClick={() => setShowHidden((value) => !value)}>{tr.showHidden.replace("{count}", String(pageLayout.hiddenCount))}</button>}
            {inspection.pages.length > 1 && <label className="yrf-page-selector">{tr.localPage}
              <select value={pageIndex} onChange={event => {
                flushCurrentChanges();
                setPageIndex(Number(event.target.value));
                setSelected(null);
                setSelectedPaths([]);
              }}>
                {inspection.pages.map(page => <option key={page.path} value={page.index}>{page.index + 1}</option>)}
              </select>
            </label>}
              {selectedObjects.length > movable.length && <span className="yrf-note yrf-locked-count" role="status"><Icon name="lock" size={12} /> {tr.lockedStay.replace("{count}", String(selectedObjects.length - movable.length))}</span>}
              <span className="yrf-note yrf-canvas-hint" title={`${tr.selectHint} ${tr.readonlyNote}`}>{tr.multiSelectHint}</span>
            </div>
            {pageLayout?.overflow && <p className="yrf-note yrf-overflow-note" role="status">{tr.pageOverflow}</p>}
            <div className="yrf-canvas-scroll" ref={setCanvasElement} tabIndex={-1} {...canvasTab}
              onPointerDownCapture={(event) => { leaveField(event); canvasTab.onPointerDownCapture(); }} onKeyDown={onCanvasKeyDown}
              onContextMenu={(event) => openMenu(event)}
              onMouseDown={(event) => {
                const target = event.target as HTMLElement, area = event.currentTarget, page = pageElement.current;
                if (event.button !== 0 || !page || target.closest(".yrf-object, .yrf-handle, .yrf-inline-edit")) return;
                // A press on a scrollbar only scrolls.
                const { left, top } = area.getBoundingClientRect();
                if (event.clientX > left + area.clientWidth || event.clientY > top + area.clientHeight) return;
                const additive = event.shiftKey || event.metaKey || event.ctrlKey;
                if (!additive) selectPaths([]);
                dragMarquee(event, page, ".yrf-object", setMarquee, (touched) => {
                  const paths = touched.flatMap((element) => element.dataset.path ?? []);
                  if (paths.length) selectPaths(additive ? [...new Set([...selectedPaths, ...paths])] : paths);
                });
              }}
              style={{ padding: CANVAS_PADDING, paddingLeft: CANVAS_PADDING + overhang * scale }}>
            <div
              className="yrf-page"
              ref={pageElement}
              style={{
                width: paperWidth * scale,
                height: canvasHeight * scale,
                backgroundImage: showGrid ? "linear-gradient(to right, #94a3b855 1px, transparent 1px), linear-gradient(to bottom, #94a3b855 1px, transparent 1px)" : undefined,
                backgroundSize: showGrid ? `${rulerStep * scale}px ${rulerStep * scale}px` : undefined,
              }}
            >
              {marquee && <div className="ui-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} />}
              {showRuler && <CanvasRulers width={paperWidth} height={canvasHeight} scale={scale} step={rulerStep} unit={tr.rawUnits} />}
              {paperHeight > 0 && Array.from({ length: Math.min(50, Math.ceil(canvasHeight / paperHeight) - 1) }, (_, index) =>
                <div key={index} className="yrf-paper-end" style={{ top: (index + 1) * paperHeight * scale }}><span>{tr.paperEnd}</span></div>)}
              {pageLayout?.placements.map(({ band, top, height, hidden }) => (
                    <div
                      key={band.path}
                      data-band={band.path}
                      className={`yrf-band ${hidden ? "yrf-band-hidden" : ""}`}
                      style={{ top: top * scale, height: height * scale }}
                      onDragOver={(event) => { if (event.dataTransfer.types.includes("application/x-yrf-object")) event.preventDefault(); }}
                      onDrop={(event) => {
                        const kind = event.dataTransfer.getData("application/x-yrf-object");
                        if (kind !== "label" && kind !== "textbox" && kind !== "shape" && kind !== "line" && kind !== "image" && kind !== "table" && kind !== "form") return;
                        event.preventDefault();
                        const rect = event.currentTarget.getBoundingClientRect();
                        addObject(kind, band.path, { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale });
                      }}
                    >
                      {band.objects.filter((object) => object.visible || showHidden).map((object) => {
                        const box = geometryChanges[object.path] ?? object.box;
                        const isText = object.kind === "label" || object.kind === "textbox";
                        return (
                          <button
                            key={object.path}
                            data-path={object.path}
                            onContextMenu={(event) => openMenu(event, object.path)}
                            className={`yrf-object kind-${object.kind
                              .replace(/[^A-Za-z0-9-]/g, "-")
                              .toLowerCase()} ${selectedPaths.includes(object.path) ? "on" : ""} ${object.editableGeometry ? "movable" : "locked"} ${object.visible ? "" : "is-hidden"}`}
                            style={(() => {
                              const declarations = parseStyleDeclarations(
                                String(draftChanges[`${object.path}.style`]?.value ?? object.style ?? ""),
                              );
                              const vertical = declarations["vertical-align"]?.toLowerCase();
                              return {
                                left: box.x * scale,
                                top: box.y * scale,
                                width: Math.max(6, box.width * scale),
                                height: Math.max(4, box.height * scale),
                                fontWeight: declarations["font-weight"],
                                fontStyle: declarations["font-style"],
                                textDecoration: declarations["text-decoration"],
                                color: declarations.color,
                                fontFamily: isText ? declarations["font-family"] : undefined,
                                justifyContent: vertical === "middle" ? "center" : vertical === "bottom" ? "flex-end" : "flex-start",
                                backgroundColor: isText && !object.filled ? undefined : declarations["background-color"],
                                borderColor: declarations["border-color"],
                                borderStyle: declarations["border-color"] ? "solid" : undefined,
                                textAlign: declarations["text-align"] as never,
                                fontSize: isText ? fontUnits(declarations["font-size"]) * scale : undefined,
                                padding: isText ? TEXT_PADDING_UNITS * scale : undefined,
                                "--yrf-wrap": textWrap(object.kind, declarations["white-space"]),
                                overflow: object.kind === "label" && declarations.overflow !== "ellipsis" ? "visible" : undefined,
                              } as React.CSSProperties;
                            })()}
                            onPointerDown={(event) => beginGesture(object, event)}
                            onClick={(event) => {
                              if (movedByGesture.current) { movedByGesture.current = false; return; }
                              selectObject(object, event.shiftKey || event.metaKey || event.ctrlKey);
                            }}
                            onDoubleClick={() => editText(object)}
                            title={`${object.kind} ${object.name}`}
                          >
                            {object.kind === "line" && <LineStroke object={object} box={box} scale={scale} />}
                            {object.barcodeKind ? <Suspense fallback={null}>
                              <BarcodePreview kind={object.barcodeKind} value={object.localFields.value ?? ""} missing={tr.barcodeValueMissing} />
                            </Suspense> : !object.supported && object.capability !== "visual" &&
                              <span className="yrf-local-preview">{object.localRichText?.map((run, index) => <span className="yrf-rich-run" key={index}
                                style={{ fontWeight: run.bold ? 700 : undefined, fontStyle: run.italic ? "italic" : undefined,
                                  textDecoration: run.underline ? "underline" : undefined }}>{run.text}</span>) ?? (object.localPreviewText || object.kind)}</span>}
                            {object.kind === "image" && object.imageData ? <img src={object.imageData} alt="" draggable={false} /> : (object.caption !== null || (object.path === selected?.path && object.editableCaption)) && <span>{object.path === selected?.path ? caption : String(draftChanges[`${object.path}.${object.textField ?? "caption"}`]?.value ?? object.caption ?? "")}</span>}
                          </button>
                        );
                      })}
                      {band.objects.filter((object) => !object.editableGeometry && selectedPaths.includes(object.path) && (object.visible || showHidden)).map((object) =>
                        <span key={`lock-${object.path}`} className="ui-lock-mark" style={{ left: object.box.x * scale, top: object.box.y * scale }}><Icon name="lock" size={12} /></span>)}
                      {editing && selected?.path === editing && bandPathOf(editing) === band.path && (() => {
                        const box = currentBox(selected), style = styleOf(selected);
                        return <textarea className="yrf-inline-edit" aria-label={tr.caption} autoFocus value={caption}
                          style={{ left: box.x * scale, top: box.y * scale, width: Math.max(40, box.width * scale), height: Math.max(18, box.height * scale),
                            fontSize: Math.max(8, fontUnits(style["font-size"]) * scale), fontWeight: style["font-weight"], fontStyle: style["font-style"], fontFamily: style["font-family"], textAlign: style["text-align"] as never }}
                          onChange={(event) => { const value = event.target.value; changeDraftField("caption", () => setCaption(value)); }}
                          onKeyDown={(event) => { if (event.key === "Escape" || event.key === "Enter" && !event.shiftKey) { event.preventDefault(); canvasElement?.focus({ preventScroll: true }); } }}
                          onFocus={(event) => event.target.select()} onBlur={() => { finishDraftField(); setEditing(null); }} />;
                      })()}
                      {!editing && movable.length > 0 && selectedBands.length === 1 && selectedBands[0] === band.path &&
                        <SelectionFrame box={unionBox(movable.map(currentBox))} scale={scale} prefix="yrf" dataName="data-yrf-handle" shared={movable.length > 1}
                          onResize={(handle, event) => beginGesture(movable[0]!, event, handle)} />}
                      {guides?.bandPath === band.path && <GuideLines guides={guides.list} scale={scale} unit={tr.rawUnits} />}
                    </div>
              ))}
            </div>
            </div>
          </>}
          </main>
          {panels.right && <PanelResizer side="right" label={tr.resizeRightPanel} width={rightWidth} onResize={setRightWidth} />}
          {panels.right && <aside className="ui-panel right yrf-right" aria-label={tr.properties}>
            <div className="ui-panel-body">
              {selected && inspection ? <YrfProperties key={selectedPaths.join("|")} tr={tr} objects={selectedObjects.length ? selectedObjects : [selected]} primary={selected}
                boxes={(selectedObjects.length ? selectedObjects : [selected]).map(currentBox)} styles={(selectedObjects.length ? selectedObjects : [selected]).map(styleOf)}
                caption={caption} dataField={dataField} captionRef={captionRef} scalars={scalarProperties} busy={busy}
                apart={selectedBands.length > 1} alignTo={alignTo} onAlignTo={setAlignTo} onBox={updateSelectedBoxes} onArrange={arrange} onFinish={finishDraftField}
                onCaption={(value) => changeDraftField("caption", () => setCaption(value))}
                onDataField={(value) => changeDraftField("dataField", () => setDataField(value))}
                onStyle={updateSelectedStyle} onScalar={setObjectProperty} onImage={importImage} onRemove={removeSelected} layer={layerOf(selected)} onLayer={moveObjectLayer}
                onOpenLinked={() => { if (report) attemptLeave(() => void open(report.file, selected.localFields.reportName)); }} />
                : <Section id="page" title={tr.page}>
                  {inspection && <p className="ui-hint">{inspection.paper.width} × {inspection.paper.height} {tr.rawUnits}</p>}
                  <p className="ui-hint">{inspection ? tr.selectHint : tr.empty}</p>
                </Section>}
            </div>
            {inspection && <PaletteDock word={(key) => tr[key]} palettes={colorPalettes({
              word: (key) => tr[key], targets: colorTargets, target: colorTarget, onTarget: setColorTarget, onColor: applyColor, swatches, swatchHint: tr.swatchFile,
            })} />}
          </aside>}
        </div>
      )}
      {menuAt && <ContextMenu label={tr.objectMenu} menu={{ ...menuAt, entries: objectMenu(menuAt.paths) }} onClose={() => setMenuAt(null)} />}
      {creating && (
        <ReportDialog className="yrf-modal-card yrf-create" label={tr.createTitle} onCancel={() => { if (!busy) setCreating(false); }}>
          <h3>{tr.createTitle}</h3>
          <p className="yrf-hint">{tr.createHint}</p>
          <div className="yrf-create-row">
            <label className="yrf-field">
              <span>{tr.template}</span>
              <select value={createTemplate} onChange={(event) => setCreateTemplate(event.target.value)}>
                {["invoice", "blank", "statement", "receipt", "loanSchedule", "aging", "collection", "voucher", "vehicleCollateral"].map(
                  (template) => (
                    <option key={template} value={template}>
                      {template === "vehicleCollateral" ? language === "id" ? "Formulir agunan kendaraan" : "Vehicle collateral form" : template}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="yrf-field grow">
              <span>{tr.path}</span>
              <input
                aria-label="New .yrf path"
                value={createPath}
                placeholder="/path/to/new-report.yrf"
                onChange={(event) => setCreatePath(event.target.value)}
              />
            </label>
          </div>
          <label className="yrf-ack">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            <span>{tr.createAck}</span>
          </label>
          {error && <p className="yrf-hint rs-error" role="alert">{error}</p>}
          <div className="yrf-actions">
            <button onClick={() => setCreating(false)}>{tr.cancel}</button>
            <button
              className="yrf-primary"
              disabled={busy || !acknowledged || !createPath.trim()}
              onClick={() => attemptLeave(() => void createFile())}
            >
              {tr.createAction}
            </button>
          </div>
        </ReportDialog>
      )}
      {leaveAction && (
        <ReportDialog className="yrf-modal-card" label={tr.unsavedTitle} onCancel={() => { if (!busy) setLeaveAction(null); }}>
            <h3>{tr.unsavedTitle}</h3>
            <p>{tr.unsavedHint}</p>
            <div className="yrf-actions">
              <button autoFocus disabled={busy} onClick={() => setLeaveAction(null)}>{tr.cancel}</button>
              <button
                onClick={() => {
                  const run = leaveAction.run;
                  setLeaveAction(null);
                  discardDrafts();
                  run();
                }}
              >
                {tr.discard}
              </button>
              <button
                className="yrf-primary"
                disabled={busy}
                onClick={() => {
                  const run = leaveAction.run;
                  void saveAll().then((ok) => {
                    if (!ok) return;
                    setLeaveAction(null);
                    run();
                  });
                }}
              >
                  {tr.saveOriginal}
              </button>
            </div>
        </ReportDialog>
      )}
    </div>
  );
}
