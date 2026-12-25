import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import ReportDialog from "./ReportDialog";
import ImageCrop from "./ImageCrop";
import { revealJsonObject } from "./code-location";
import TabularImport, { type ImportSheet } from "./TabularImport";
import SampleIssues from "./SampleIssues";
import { sampleFieldRules, validateSampleData } from "../../../../src/reports/core/sample-validation";
import DatasetRules from "./DatasetRules";
import { validLinkedReportArguments } from "../../../../src/reports/core/subreport";
import { parseUniqueJson } from "../../../../src/reports/formats/yrf/patch";
import {
  DEFAULT_LIMITS,
  type ReportBand,
  type ReportDocumentV1,
  type ReportElement,
} from "../../../../src/reports/core/types";
import { reportEn, reportId, type ReportKey } from "./i18n";
import "./report-studio.css";
import YrfInspector from "./YrfInspector";
import ReportHelp from "./ReportHelp";
import CanvasRulers from "./CanvasRulers";
import ReportLayers from "./ReportLayers";
import ReportProperties, { PageProperties } from "./ReportProperties";
import { LinkedReports, ReportParameters } from "./ReportData";
import { STYLE_PRESETS } from "./style-presets";
import { dragMarquee, rememberedZoom, rememberZoom, useCanvasTab, useCanvasView, useDrawing, type Drawn } from "../../ui/canvas";
import { Icon } from "../../ui/icons";
import { IconButton, PanelResizer, PanelTabs, Section, usePanels, usePanelWidth, useStoredChoice } from "../../ui/panel";
import { tableHeaderGroups, tableHeaderMatrix, tableHeaderTextColor } from "../../../../src/reports/core/table";
import { bandsInPrintOrder, pageNumberText } from "../../../../src/reports/core/print-layout";
import { asRecord, csvToRecords, firstValue, parseCsv } from "../../../../src/reports/core/data";
import { watermarkLayout } from "../../../../src/reports/core/watermark";
import { imagePosition } from "../../../../src/reports/core/image-position";
import { dataImageKind, imagePath, reportImage } from "../../../../src/reports/core/image-source";
import { ChartView } from "./ReportChart";
import { canHoldSample, isAmount, withSampleValue } from "./sample-data";
import { amountInWords, fieldSample, printDate } from "./field-expressions";
import { appendPdfPages, appendReportSections } from "./report-imports";
import { addPageNumber, addSignatures, PAGE_NUMBER, PAGE_NUMBER_PROPS } from "./blocks";
import { readPicture, type Picture, type PictureError } from "./pictures";
import {
  arrangeObjects, boxesFrom, canReceive, contentWidth, copiedObjects, COPY_OFFSET_MM, copyObjects, dropObjects, followTexts, freePictureBox, movableIds, offsetObjects, orderObjects, pasteObjects,
  resizeObjects, snapTargets, type CopiedObject,
} from "./move-objects";
import {
  DRAG_START_PX, guidesFor, lockAxis, resizeFrame, smallestFrame, SNAP_PX, snapMove, snapResize, unionBox, type Box, type Guide, type Handle,
} from "../../canvas/geometry";
import { canvasAction, isTyping } from "../../ui/shortcuts";
import { heldObjects, holdObjects } from "../../ui/clipboard";
import { colorPalettes, PaletteDock, ToolStrip, useColorTarget, useToolEscape, type Tool } from "../../ui/palettes";
import { SavedItems, StylePalette } from "./SavedItems";
import { drawOrder, wrapMode, wrappedText } from "../../../../src/reports/core/text-wrap";
import { lineBackground, lineStroke } from "../../../../src/reports/core/line";
import WrapControls, { defaultWrap } from "./WrapControls";
import WrapPoints from "./WrapPoints";
import type { Point } from "./wrap-outline";
import { colorPatch, colorTargets, keepPieces, reportSwatches, savedPieces, savedStyles, styleOf, stylePatch, withStyles, withSwatch, type Piece } from "./saved-styles";
import { ContextMenu, isSelectionClick, type MenuEntry } from "../../ui/context-menu";
import { GuideLines, SelectionFrame } from "../../ui/canvas-overlay";
import { rememberColor } from "../../ui/colors";
import { ALIGN_TO, type AlignTo, type ArrangeAction } from "../../ui/arrange";

const MM_TO_PX = 96 / 25.4;
const MIN_ELEMENT_MM = 2;
/** Thickness of a new line. */
const LINE_MM = 0.4;
const PT_TO_PX = 96 / 72;
/** Where a picture goes: in an image object that is there, or in a new one. */
type PicturePlace = { replace: string; keepAlt?: boolean } | { bandId?: string; x?: number; y?: number };
const BarcodePreview = lazy(() => import("./BarcodePreview"));
const LEFT_TABS = ["layers", "add", "files", "data"] as const;
const TAB_NAMES: Record<(typeof LEFT_TABS)[number], [ReportKey, string]> = {
  layers: ["tabLayers", "layers"], add: ["tabAdd", "add"], files: ["tabFiles", "folder"], data: ["tabData", "data"],
};
const PALETTE_TYPES = ["text", "rect", "line", "image", "field", "table", "form", "barcode", "chart", "imageData", "watermark", "printDate", "words", "pageNumber", "signature2", "signature3", "signature4"] as const;
type PaletteType = typeof PALETTE_TYPES[number];

/** The sample data as an object, empty when there is none yet. Nothing for text that is not such JSON. */
function readSample(text: string): Record<string, unknown> | undefined {
  if (!text.trim()) return {};
  try {
    const value = parseUniqueJson(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

interface TemplateInfo {
  id: string;
  name: { en: string; id: string };
  description: { en: string; id: string };
  styleFamily: string;
}

interface FormatInfo {
  id: string;
  label: string;
  extensions: string[];
  phase: string;
  fidelity: string;
  operations: Record<string, string>;
  notes: string;
}

interface StudioState {
  root: string | null;
  context: string | null;
  formats?: FormatInfo[];
  source: string | null;
  files: string[];
  templates: TemplateInfo[];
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
  truncated: boolean;
  suggestions: Array<{ path: string }>;
}

interface Issue {
  code: string;
  path?: string;
  message: string;
}

interface OpenResult {
  file: string;
  root: string;
  hash: string;
  document: ReportDocumentV1;
  warnings: Issue[];
}

interface PreviewResult {
  html: string;
  warnings: Issue[];
}

export interface ReportStudioProps {
  token: string;
  language: "en" | "id";
  onExit: () => void;
  context?: "home" | "project";
}

async function request<T>(token: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "X-UIUX-Token": token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const validation = Array.isArray(data.errors) ? issues(data.errors as Issue[]) : [];
    const error = new Error(
      typeof data.error === "string" ? data.error : validation[0] ?? `HTTP ${response.status}`,
    ) as Error & { code?: string };
    error.code = typeof data.code === "string" ? data.code : undefined;
    throw error;
  }
  return data as T;
}

function issues(list: Issue[] | undefined): string[] {
  return (list ?? []).map((issue) => `${issue.path ?? ""} ${issue.message}`.trim());
}

const TEXT_INPUTS = new Set(["text", "search", "url", "email", "password", "number", "tel", "date", "time", "datetime-local"]);
const isTextEntry = (target: EventTarget | null) => target instanceof HTMLTextAreaElement ||
  target instanceof HTMLInputElement && TEXT_INPUTS.has(target.type) || target instanceof HTMLElement && target.isContentEditable;

type ReportExport = { file: string; mime: string; base64: string; warnings?: string[] };

export default function ReportStudio({ token, language, onExit, context = "home" }: ReportStudioProps) {
  const dict = language === "id" ? reportId : reportEn;
  const tr = (key: ReportKey) => dict[key];

  const [state, setState] = useState<StudioState | null>(null);
  const [document, setDocument] = useState<ReportDocumentV1 | null>(null);
  const [file, setFile] = useState("");
  const [openedRoot, setOpenedRoot] = useState("");
  const [hash, setHash] = useState("");
  const [savedJson, setSavedJson] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  /** Double-clicking a group opens it, so its objects can be selected one by one. */
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [alignTo, setAlignTo] = useStoredChoice<AlignTo>("uiux-align-to", ALIGN_TO, "selection");
  const [guides, setGuides] = useState<{ bandId: string; list: Guide[] } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ bandId: string; refused: boolean; x: number; y: number } | null>(null);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; ids: string[] } | null>(null);
  const pasted = useRef({ value: null as unknown, count: 0 });
  const [tool, setTool] = useState<Tool>("select");
  useToolEscape(tool, setTool);
  /** The object whose outline for text is being edited. */
  const [outlineId, setOutlineId] = useState<string | null>(null);
  const [pieces, setPieces] = useState(savedPieces);
  const [scrollArea, setScrollArea] = useState<HTMLDivElement | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [tab, setTab] = useState<"design" | "code" | "preview">("design");
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(false);
  const [showRuler, setShowRuler] = useState(false);
  const [templateId, setTemplateId] = useState("invoice");
  const [styleFamily, setStyleFamily] = useState("corporateNavy");
  const [filename, setFilename] = useState("invoice.report.json");
  const [folder, setFolder] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [exportFormat, setExportFormat] = useState<"pdf" | "csv" | "html" | "xlsx" | "docx">("pdf");
  const [pendingExport, setPendingExport] = useState<ReportExport | null>(null);
  const exportFormatInput = useRef<HTMLSelectElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const folderPickerButton = useRef<HTMLButtonElement>(null);
  const reportSearchInput = useRef<HTMLInputElement>(null);
  const [folderError, setFolderError] = useState("");
  const [pickingFolder, setPickingFolder] = useState(false);
  const [past, setPast] = useState<ReportDocumentV1[]>([]);
  const [future, setFuture] = useState<ReportDocumentV1[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ run: () => void } | null>(null);
  const [sampleByReport, setSampleByReport] = useState<Record<string, string>>({});
  const [sampleCheck, setSampleCheck] = useState<{ key: string; text: string; result: ReturnType<typeof validateSampleData> } | null>(null);
  const [importDataset, setImportDataset] = useState("");
  const [reviewImport, setReviewImport] = useState(false);
  const [linkArgumentEdit, setLinkArgumentEdit] = useState<{ link: string; text: string; invalid: boolean } | null>(null);
  const [cropSource, setCropSource] = useState<{ id: string; src: string; key: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<{ key: string; dataset: string; sheets: ImportSheet[] } | null>(null);
  const workbookInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const pdfTextInput = useRef<HTMLInputElement>(null);
  const subreportInput = useRef<HTMLInputElement>(null);
  const currentSampleKey = useRef("");
  const importGeneration = useRef(0);
  const [sampleError, setSampleError] = useState("");
  const [mode, setMode] = useState<"native" | "yrf">("native");
  const [yrfInitialPath, setYrfInitialPath] = useState<string>("");
  const [browse, setBrowse] = useState<BrowseResult | null>(null);
  const [browseFailed, setBrowseFailed] = useState(false);
  const [codeText, setCodeText] = useState("");
  const codeArea = useRef<HTMLTextAreaElement>(null);
  const [codeTarget, setCodeTarget] = useState<{ id: string } | null>(null);
  const [codeLine, setCodeLine] = useState<number | null>(null);
  useLayoutEffect(() => {
    setCodeLine(tab === "code" && codeTarget && codeArea.current ? revealJsonObject(codeArea.current, codeTarget) : null);
  }, [tab, codeTarget]);
  const [codeErrors, setCodeErrors] = useState<string[]>([]);
  const [codeEdited, setCodeEdited] = useState(false);
  const [overflowCount, setOverflowCount] = useState(0);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const imageDocumentRef = useRef(document);
  const imageReadGeneration = useRef(0);
  const pictureInput = useRef<HTMLInputElement>(null);
  const picturePlace = useRef<PicturePlace>({});
  /** A picture that was just added is selected, but the next paste adds another one. Once the user selects it, a paste replaces it. */
  const newPicture = useRef<string | null>(null);
  imageDocumentRef.current = document;
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [sampleSchema, setSampleSchema] = useState<string>("");
  const [showFormats, setShowFormats] = useState(false);
  const [expandedBands, setExpandedBands] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!selectedId || !document) return;
    const band = document.bands.find((item) => item.elements.some((element) => element.id === selectedId));
    if (band) setExpandedBands(new Set([band.id]));
  }, [selectedId]);
  const [flow, setFlow] = useState<"landing" | "open" | "create">("landing");
  const [showStart, setShowStart] = useState(true);
  const [reportSearch, setReportSearch] = useState("");
  const panels = usePanels();
  const [leftWidth, setLeftWidth] = usePanelWidth("left", 280);
  const [rightWidth, setRightWidth] = usePanelWidth("right", 290);
  const [leftTab, setLeftTab] = useStoredChoice("uiux-tab-report", LEFT_TABS, "layers");
  /** Without a report there is nothing to list or add, only files to open. */
  const activeTab = document ? leftTab : "files";
  const [creating, setCreating] = useState(false);
  const canvasTab = useCanvasTab(panels.toggleAll);
  const revealReports = () => {
    if (document) setLeftTab("files");
    panels.setLeft(true);
  };
  const resizeRef = useRef<{
    pointerId: number;
    target: Element;
    snapshot: ReportDocumentV1;
    next: ReportDocumentV1;
    ids: string[];
    bandId: string;
    handle: Handle;
    startX: number;
    startY: number;
    /** The shared frame of the selection when the press started. */
    frame: Box;
    limits: { minWidth: number; minHeight: number };
    targets: Box[];
  } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    target: Element;
    snapshot: ReportDocumentV1;
    next: ReportDocumentV1;
    ids: string[];
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    bandId: string;
    frame: Box;
    targets: Box[];
  } | null>(null);
  /** Pressing one of several selected objects may start a group drag. Only a plain click narrows the selection. */
  const narrowOnRelease = useRef<string[] | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const dirty = (document ? JSON.stringify(document) !== savedJson : false) || codeEdited;
  const sampleKey = file && openedRoot ? `uiux-report-sample:${JSON.stringify([openedRoot, file])}` : "";
  const sampleJson = sampleByReport[sampleKey] ?? "";
  currentSampleKey.current = sampleKey;
  const currentSample = useRef(sampleJson);
  currentSample.current = sampleJson;
  const updateSample = (value: string) => {
    importGeneration.current += 1;
    setSampleCheck(null);
    setSampleError("");
    setSampleByReport(current => ({ ...current, [sampleKey]: value }));
    if (sampleKey) {
      try {
        if (value) sessionStorage.setItem(sampleKey, value);
        else sessionStorage.removeItem(sampleKey);
      } catch { /* The current editor still holds the sample when storage is unavailable. */ }
    }
  };

  const canvasData = useMemo(() => sampleJson.trim() ? readSample(sampleJson) : undefined, [sampleJson]);

  const sampleFields = Object.entries(canvasData ?? {}).flatMap(([name, raw]) => {
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value && typeof value === "object" && !Array.isArray(value) ? Object.keys(value).map((key) => `${name}.${key}`) : [];
  });

  useEffect(() => {
    if (!canvasData) {
      setSampleSchema("");
      return;
    }
    const parts = Object.entries(canvasData).map(([key, value]) => {
      if (Array.isArray(value) && value.length > 0 && typeof value[0] === "object" && value[0]) {
        return `${key} (${value.length}): ${Object.keys(value[0] as object).slice(0, 8).join(", ")}`;
      }
      return `${key}: ${Array.isArray(value) ? `array(${value.length})` : typeof value}`;
    });
    setSampleSchema(parts.join(" · "));
  }, [canvasData]);

  const loadBrowse = useCallback(
    async (scopeContext = false) => {
      try {
        const query = scopeContext ? "?format=all&scope=context" : "?format=all";
        const next = await request<BrowseResult>(token, `reports/browse${query}`);
        setBrowse(next);
        setBrowseFailed(false);
      } catch {
        setBrowse(null);
        setBrowseFailed(true);
      }
    },
    [token],
  );

  const refreshState = useCallback(async () => {
    try {
      const next = await request<StudioState>(token, "reports/state");
      setState(next);
      if (next.root) setFolder(next.root);
      if (next.root || (context === "project" && next.context)) await loadBrowse(!next.root);
    } catch (error) {
      setErrors([(error as Error).message]);
    }
  }, [token, context, loadBrowse]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const call = async <T,>(route: string, body: unknown): Promise<T> => {
    setBusy(true);
    setErrors([]);
    setMessage("");
    try {
      return await request<T>(token, `reports/${route}`, body);
    } finally {
      setBusy(false);
    }
  };

  const adopt = (result: OpenResult) => {
    imageReadGeneration.current += 1;
    importGeneration.current += 1;
    setDocument(result.document);
    setFile(result.file);
    setOpenedRoot(result.root);
    setHash(result.hash);
    setSavedJson(JSON.stringify(result.document));
    const key = `uiux-report-sample:${JSON.stringify([result.root, result.file])}`;
    try {
      const stored = sessionStorage.getItem(key);
      if (stored !== null) setSampleByReport(current => ({ ...current, [key]: current[key] ?? stored }));
    } catch { /* Session storage is optional. */ }
    setImportDataset("");
    setSampleError("");
    setWarnings(issues(result.warnings));
    selectIds([]);
    setSelectedBand(result.document.bands[0]?.id ?? null);
    setExpandedBands(result.document.bands[0] ? new Set([result.document.bands[0].id]) : new Set());
    setTab("design");
    setCreating(false);
    setLeftTab((current) => current === "files" ? "layers" : current);
    panels.revealCanvas();
  };

  const selectFolder = async (selection: { path: string } | { useDefault: true }) => {
    setFolderError("");
    try {
      const next = await call<StudioState>("root", selection);
      if (!next.root) throw new Error(tr("chooseFolderFirst"));
      setState(next);
      setFolder(next.root);
      revealReports();
      await loadBrowse(false);
      return next.root;
    } catch (error) {
      setFolderError("useDefault" in selection ? tr("defaultReportFolderUnavailable") : (error as Error).message);
      return null;
    }
  };

  const chooseFolder = async (focusReportList: boolean, startPath: string | null | undefined) => {
    const trigger = window.document.activeElement;
    setBusy(true);
    setPickingFolder(true);
    setFolderError("");
    let reportFolderAvailable = Boolean(startPath);
    try {
      const picked = await request<{ path: string; unavailable: boolean }>(
        token,
        "pick-directory",
        { startPath },
      );
      if (picked.path) {
        reportFolderAvailable = Boolean(await selectFolder({ path: picked.path }));
      } else if (picked.unavailable) {
        reportFolderAvailable = false;
        setFolderError(tr("reportFolderPickerUnavailable"));
      }
    } catch {
      reportFolderAvailable = false;
      setFolderError(tr("reportFolderPickerUnavailable"));
    } finally {
      // A field that is still disabled cannot take the focus below.
      flushSync(() => { setPickingFolder(false); setBusy(false); });
      const focusTarget = reportFolderAvailable && focusReportList ? reportSearchInput : folderInput;
      requestAnimationFrame(() => {
        const focused = window.document.activeElement;
        if (!focused || focused === window.document.body || focused === trigger) focusTarget.current?.focus();
      });
    }
  };

  const useFolder = async () => {
    if (!folder.trim()) return;
    await selectFolder({ path: folder.trim() });
  };

  const openEntry = async (entry: BrowseEntry) => {
    if (entry.kind === "yrf") {
      setYrfInitialPath(entry.absolute);
      setMode("yrf");
      return;
    }
    if (!state?.root) {
      const separator = Math.max(entry.absolute.lastIndexOf("/"), entry.absolute.lastIndexOf("\\"));
      const directory = entry.absolute.slice(0, separator + 1);
      if (await selectFolder({ path: directory })) await performOpen(entry.name);
      return;
    }
    await performOpen(entry.path);
  };

  const applyCode = async () => {
    let parsed: unknown;
    try {
      parsed = parseUniqueJson(codeText);
    } catch (error) {
      setCodeErrors([(error as Error).message]);
      return;
    }
    try {
      const result = await request<{ ok: boolean; errors: Issue[] }>(token, "reports/validate", {
        document: parsed,
      });
      if (!result.ok) {
        setCodeErrors(
          result.errors.map((issue) => `${issue.path ?? "$"}: ${issue.message}`),
        );
        return;
      }
      commit(parsed as ReportDocumentV1, true);
      setCodeErrors([]);
      setCodeEdited(false);
      setMessage(tr("codeApplied"));
    } catch (error) {
      setCodeErrors([(error as Error).message]);
    }
  };

  const performCreate = async () => {
    try {
      const result = await call<OpenResult>("create", {
        templateId,
        file: filename,
        styleFamily,
        locale: language === "id" ? "id-ID" : "en-US",
      });
      adopt(result);
      await loadBrowse(false);
    } catch (error) {
      const typed = error as Error & { code?: string };
      setErrors([typed.code === "FILE_EXISTS" ? tr("exists") : typed.message]);
    }
  };

  const performOpen = async (target: string) => {
    try {
      adopt(await call<OpenResult>("open", { file: target }));
    } catch (error) {
      setErrors([(error as Error).message]);
    }
  };

  const guardUnsaved = (run: () => void) => {
    if (dirty) setConfirmAction({ run });
    else run();
  };

  const createReport = () => guardUnsaved(() => void performCreate());

  const save = async (): Promise<boolean> => {
    if (!document) return false;
    if (codeEdited) {
      setErrors([tr("applyCodeFirst")]);
      return false;
    }
    try {
      const result = await call<{ hash: string; warnings: Issue[] }>("save", {
        file,
        expectedRoot: openedRoot,
        expectedHash: hash,
        document,
      });
      setHash(result.hash);
      setSavedJson(JSON.stringify(document));
      setWarnings(issues(result.warnings));
      setMessage(tr("saved"));
      await loadBrowse(false);
      return true;
    } catch (error) {
      const typed = error as Error & { code?: string };
      setErrors([typed.code === "CONFLICT" ? tr("conflict") :
        typed.code === "REPORT_FOLDER_CHANGED" ? tr("reportFolderChanged") : typed.message]);
      return false;
    }
  };

  const downloadReport = (result: ReportExport) => {
    const bytes = Uint8Array.from(atob(result.base64), character => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: result.mime }));
    const link = window.document.createElement("a");
    link.href = url;
    link.download = result.file;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setMessage(`${tr("exported")}: ${result.file}`);
  };

  const exportDocument = async () => {
    if (!document) return;
    const parsed = parseSampleData();
    if (!parsed.valid) {
      setErrors([tr("fixSampleData")]);
      return;
    }
    try {
      const result = await call<ReportExport>("export", {
        document,
        format: exportFormat,
        data: parsed.data ?? {},
        expectedRoot: openedRoot,
        file,
      });
      setWarnings(result.warnings ?? []);
      if (result.warnings?.length) setPendingExport(result);
      else downloadReport(result);
    } catch (error) {
      setErrors([(error as Error).message]);
    }
  };

  const parseSampleData = (): { valid: boolean; data?: Record<string, unknown> } => {
    if (!sampleJson.trim()) {
      setSampleError("");
      return { valid: true };
    }
    try {
      const value = parseUniqueJson(sampleJson);
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new Error(tr("sampleInvalid"));
      }
      setSampleError("");
      return { valid: true, data: value as Record<string, unknown> };
    } catch (error) {
      setSampleError(error instanceof Error ? error.message : tr("sampleInvalid"));
      return { valid: false };
    }
  };

  const checkSampleData = () => {
    const parsed = parseSampleData();
    if (!parsed.valid || !document) { setSampleCheck(null); return; }
    setSampleCheck({ key: sampleKey, text: sampleJson, result: validateSampleData(document.datasets, parsed.data ?? {}) });
  };

  const rulesDataset = document?.datasets.find(dataset => dataset.id === importDataset) ?? document?.datasets[0];

  const refreshPreview = async () => {
    if (!document) return;
    const parsed = parseSampleData();
    if (!parsed.valid) {
      setErrors([tr("fixSampleData")]);
      return;
    }
    try {
      const result = await call<PreviewResult>("preview", {
        document,
        data: parsed.data,
        expectedRoot: openedRoot,
        file,
      });
      setPreviewHtml(result.html);
      setWarnings(issues(result.warnings));
      setTab("preview");
      panels.revealCanvas();
    } catch (error) {
      setErrors([(error as Error).message]);
    }
  };

  const selected = useMemo<ReportElement | null>(() => {
    if (!document || !selectedId) return null;
    for (const band of document.bands) {
      const found = band.elements.find((element) => element.id === selectedId);
      if (found) return found;
    }
    return null;
  }, [document, selectedId]);

  const commit = (next: ReportDocumentV1, fromCode = false) => {
    if (!document) return;
    if (!fromCode) next = followTexts(document, next);
    if (!fromCode) {
      const locked = document.bands.flatMap(band => band.elements).filter(element => element.props.contentLocked === true);
      if (locked.length) {
        const elements = new Map(next.bands.flatMap(band => band.elements).map(element => [element.id, element]));
        const settings = new Set(["contentLocked", "layoutLocked", "deleteLocked", "outputHidden"]);
        const contents = (element: ReportElement) => JSON.stringify([
          Object.entries(element.props).filter(([key]) => !settings.has(key)).sort(([a], [b]) => a.localeCompare(b)),
          element.bindings,
        ]);
        if (locked.some(element => {
          const changed = elements.get(element.id);
          return changed && contents(element) !== contents(changed);
        })) {
          setMessage(tr("contentLocked"));
          return;
        }
      }
    }
    setPast((entries) => [...entries.slice(-49), document]);
    setFuture([]);
    setDocument(next);
  };

  /** For work that ends after a later render. */
  const latestCommit = useRef(commit);
  latestCommit.current = commit;

  const selectIds = (ids: string[]) => {
    newPicture.current = null;
    setSelectedIds(ids);
    setSelectedId(ids.length ? ids[ids.length - 1]! : null);
  };

  const selectedElements = useMemo(
    () =>
      document
        ? document.bands.flatMap((band) => band.elements).filter((element) => selectedIds.includes(element.id))
        : [],
    [document, selectedIds],
  );
  const [colorTarget, setColorTarget] = useColorTarget(useMemo(() => colorTargets(selectedElements), [selectedElements]));
  const selectionSpansBands = !!document && document.bands.filter((band) =>
    band.elements.some((element) => selectedIds.includes(element.id)),
  ).length > 1;

  const selectionIsGroup =
    selectedElements.length > 1 &&
    selectedElements.every(
      (element) => element.groupId && element.groupId === selectedElements[0]?.groupId,
    );

  const groupIds = new Set(selectedElements.map(element => element.groupId).filter(Boolean));
  const moveElements = document?.bands.flatMap(band => band.elements).filter(element =>
    selectedIds.includes(element.id) || !!element.groupId && groupIds.has(element.groupId)) ?? [];
  const moveElementIds = new Set(moveElements.map(element => element.id));
  const hasLayoutLock = moveElements.some(element => element.props.layoutLocked === true);
  const movable = useMemo(() => document ? movableIds(document, selectedIds) : [], [document, selectedIds]);
  const fixedCount = selectedElements.length - movable.length;
  const nothingMoves = selectedElements.length > 0 && movable.length === 0;
  const hasDeleteLock = selectedElements.some(element => element.props.deleteLocked === true);
  const moveBottom = moveElements.reduce((bottom, element) => Math.max(bottom, element.box.y + element.box.height), 0);
  const moveTargets = document?.bands.filter(band =>
    moveElements.length > 0 && !hasLayoutLock && canReceive(document, band, moveElements) &&
    moveElements.some(element => !band.elements.includes(element))
  ) ?? [];

  const moveToSection = (bandId: string) => {
    const target = moveTargets.find(band => band.id === bandId);
    if (!document || !target) return;
    const offset = Math.min(0, target.height - moveBottom);
    const moved = moveElements.map(element => ({ ...element, box: { ...element.box, y: element.box.y + offset } }));
    commit({ ...document, bands: document.bands.map(band => {
      const elements = band.elements.filter(element => !moveElementIds.has(element.id));
      return { ...band, elements: band.id === target.id ? [...elements, ...moved] : elements };
    }) });
    setSelectedBand(target.id);
    selectIds(moved.map(element => element.id));
  };

  const arrange = (action: ArrangeAction) => {
    if (!document) return;
    // One object has nothing else in the selection to line up with.
    const next = arrangeObjects(document, selectedIds, action, selectedElements.length < 2 && alignTo === "selection" ? "section" : alignTo);
    if (next !== document) commit(next);
  };

  /** Changes every selected object in one undo step. An `undefined` value removes the property. */
  const patchSelection = (change: (element: ReportElement) => Partial<ReportElement>) => {
    if (!document || !selectedIds.length) return;
    commit({
      ...document,
      bands: document.bands.map((band) => ({
        ...band,
        elements: band.elements.map((element) =>
          selectedIds.includes(element.id) ? { ...element, ...change(element) } : element,
        ),
      })),
    });
  };

  const patchSelectionProps = (patch: Record<string, unknown>) => patchSelection((element) => {
    const props = { ...element.props };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) delete props[key];
      else props[key] = value;
    }
    return { props };
  });

  const moveBand = (bandId: string, direction: -1 | 1) => {
    if (!document) return;
    const index = document.bands.findIndex((band) => band.id === bandId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= document.bands.length) return;
    const bands = [...document.bands];
    const [moved] = bands.splice(index, 1);
    if (!moved) return;
    bands.splice(target, 0, moved);
    commit({ ...document, bands });
  };

  const moveLayer = (bandId: string, elementId: string, direction: -1 | 1) => {
    if (!document) return;
    const bands = document.bands.map((band) => {
      if (band.id !== bandId) return band;
      const index = band.elements.findIndex((item) => item.id === elementId), target = index + direction;
      if (index < 0 || target < 0 || target >= band.elements.length) return band;
      const elements = [...band.elements];
      const [moved] = elements.splice(index, 1);
      elements.splice(target, 0, moved!);
      return { ...band, elements };
    });
    commit({ ...document, bands });
  };

  const orderSelection = (front: boolean, ids = selectedIds) => {
    if (!document) return;
    const next = orderObjects(document, ids, front);
    if (next !== document) commit(next);
  };

  const groupSelection = () => {
    if (!document || moveElements.length < 2) return;
    const groupId = `group-${crypto.randomUUID()}`;
    commit({
      ...document,
      bands: document.bands.map((band) => ({
        ...band,
        elements: band.elements.map((element) =>
          moveElementIds.has(element.id) ? { ...element, groupId } : element,
        ),
      })),
    });
    selectIds(moveElements.map(element => element.id));
  };

  const ungroupSelection = () => {
    if (!document) return;
    commit({
      ...document,
      bands: document.bands.map((band) => ({
        ...band,
        elements: band.elements.map((element) => {
          if (!moveElementIds.has(element.id)) return element;
          const next = { ...element };
          delete next.groupId;
          return next;
        }),
      })),
    });
  };

  const undo = () => {
    const previous = past.at(-1);
    if (!previous || !document) return;
    setPast((entries) => entries.slice(0, -1));
    setFuture((entries) => [document, ...entries].slice(0, 50));
    setDocument(previous);
  };

  const redo = () => {
    const next = future[0];
    if (!next || !document) return;
    setFuture((entries) => entries.slice(1));
    setPast((entries) => [...entries.slice(-49), document]);
    setDocument(next);
  };

  const patchDocument = (patch: Partial<ReportDocumentV1>) => {
    if (!document) return;
    commit({ ...document, ...patch });
  };

  const patchBand = (bandId: string, patch: Partial<ReportBand>) => {
    if (!document) return;
    commit({
      ...document,
      bands: document.bands.map((band) => (band.id === bandId ? { ...band, ...patch } : band)),
    });
  };

  const patchElement = (patch: Partial<ReportElement>) => {
    if (!document || !selectedId) return;
    commit({
      ...document,
      bands: document.bands.map((band) => ({
        ...band,
        elements: band.elements.map((element) =>
          element.id === selectedId ? { ...element, ...patch } : element,
        ),
      })),
    });
  };

  const patchElementBox = (patch: Partial<ReportElement["box"]>) => {
    if (!selected || !movable.includes(selected.id)) return;
    patchElement({ box: { ...selected.box, ...patch } });
  };

  /** A turned line keeps its length and thickness, as far as its section and the page have room. */
  const turnLines = (vertical: boolean) => {
    if (!document) return;
    const bands = new Map(document.bands.flatMap((band) => band.elements.map((element) => [element.id, band] as const)));
    patchSelection((element) => {
      const { vertical: before, thickness } = lineStroke(element), { x, y } = element.box, band = bands.get(element.id)!;
      if (element.type !== "line" || before === vertical || !movable.includes(element.id)) return {};
      const room = vertical ? band.height : contentWidth(document);
      const length = Math.max(thickness, Math.min(Math.max(element.box.width, element.box.height), room));
      return { box: vertical ? { x, y: Math.max(0, Math.min(y, room - length)), width: thickness, height: length }
        : { x: Math.max(0, Math.min(x, room - length)), y, width: length, height: thickness } };
    });
  };

  const addElement = (
    type: PaletteType,
    position?: { x: number; y: number; bandId: string; size?: { width: number; height: number } | null },
  ) => {
    if (!document) return;
    if (type === "watermark") {
      if (!document.watermark) patchDocument({ watermark: { text: "DRAFT" } });
      selectIds([]);
      setMessage(tr("watermarkAdded"));
      return;
    }
    const bandId = position?.bandId ?? selectedBand ?? document.bands[0]?.id;
    const band = document.bands.find((item) => item.id === bandId);
    if (!band) return;
    const x = position?.x ?? 8;
    const y = position?.y ?? 8;
    if (type === "signature2" || type === "signature3" || type === "signature4" || type === "pageNumber" && !position) {
      const stamp = Date.now().toString(36);
      const block = type === "pageNumber" ? addPageNumber(document, selectedBand, stamp)
        : addSignatures(document, Number(type.at(-1)) as 2 | 3 | 4, stamp, position && { bandId: band.id, y: position.y });
      if (!block) { setMessage(tr("signatureNoRoom")); return; }
      commit(block.document);
      setOpenGroup(null);
      setSelectedBand(block.bandId);
      selectIds(block.ids);
      return block.ids[0];
    }
    const base = `el-${type}-${Date.now().toString(36)}`;
    const make = (suffix: string, overrides: Partial<ReportElement>): ReportElement => ({
      id: `${base}${suffix}`,
      type: "text",
      box: { x, y, width: 60, height: 8 },
      props: { text: "Teks baru", fontSize: 9 },
      ...overrides,
    });
    let created: ReportElement[];
    if (type === "form") {
      created = [
        make("label", {
          box: { x, y, width: 60, height: 6 },
          props: { text: "Label", fontSize: 8, fontWeight: 600 },
        }),
        make("field", {
          type: "field",
          box: { x, y: y + 6, width: 60, height: 7 },
          props: { label: "", fontSize: 9 },
          bindings: { path: "" },
        }),
      ];
    } else if (type === "table") {
      created = [
        make("", {
          type: "table",
          box: { x, y, width: 120, height: 30 },
          props: {
            columns: [
              { key: "column1", label: "Kolom 1", width: 60, align: "left" },
              { key: "column2", label: "Kolom 2", width: 60, align: "right" },
            ],
            headerRepeat: true,
            rowHeight: 7,
            emptyText: "",
          },
          bindings: { path: "" },
        }),
      ];
    } else if (type === "barcode") {
      created = [make("", { type: "barcode", box: { x, y, width: 55, height: 16 },
        props: { barcodeKind: "code128", barcodeValue: "ITEM-001" } })];
    } else if (type === "chart") {
      created = [make("", { type, box: { x, y, width: Math.min(90, contentWidth(document)), height: Math.min(50, Math.max(25, band.height - y)) },
        props: { chartType: "bar", title: tr("chartTitle"), labels: ["A", "B", "C"], values: [30, 50, 40] } })];
    } else if (type === "imageData") {
      const path = sampleFields.find((field) => dataImageKind(firstValue(canvasData, field))) ?? `${document.datasets[0]?.id ?? "branch"}.picture`;
      created = [make("", { type: "image", box: { x, y, width: 40, height: 20 }, props: { src: "", alt: "" }, bindings: { path } })];
    } else if (type === "printDate" || type === "words") {
      const amount = sampleFields.find((field) => isAmount(firstValue(canvasData, field))) ?? `${document.datasets[0]?.id ?? "invoice"}.total`;
      created = [make("", { type: "field", box: { x, y, width: type === "words" ? 100 : 50, height: type === "words" ? 10 : 6 },
        props: { label: "", fontSize: 9, expression: type === "words" ? amountInWords(amount, "rupiah") : printDate("long") } })];
    } else if (type === "pageNumber") {
      created = [make("", { type, box: { x, y, ...PAGE_NUMBER }, props: { ...PAGE_NUMBER_PROPS } })];
    } else if (type === "field") {
      created = [
        make("", {
          type: "field",
          box: { x, y, width: 60, height: 7 },
          props: { label: "Field", fontSize: 9 },
          bindings: { path: "" },
        }),
      ];
    } else {
      created = [
        make("", {
          type,
          box:
            type === "line"
              ? { x, y, width: 80, height: LINE_MM }
              : { x, y, width: 60, height: type === "text" ? 8 : 20 },
          props:
            type === "text"
              ? { text: "Teks baru", fontSize: 9 }
              : type === "line"
                ? { color: "#C7D0DE" }
                : type === "image"
                  ? { src: "", alt: "" }
                  : { strokeWidth: 0.3, color: "#C7D0DE" },
        }),
      ];
    }
    if (type === "image" || type === "imageData" || type === "rect" || type === "barcode" || type === "chart") created = created.map((element) => ({ ...element, props: { ...element.props, ...defaultWrap() } }));
    if (position?.size && created.length === 1) {
      const width = Math.max(MIN_ELEMENT_MM, Math.min(position.size.width, contentWidth(document)));
      const height = Math.max(MIN_ELEMENT_MM, Math.min(position.size.height, band.height));
      // A line runs along the longer side of the drag.
      const upright = type === "line" && position.size.height > position.size.width;
      created = [{ ...created[0]!, box: { x, y, width: upright ? LINE_MM : width, height: type === "line" && !upright ? LINE_MM : height } }];
    }
    if (position) {
      const right = Math.max(...created.map(({ box }) => box.x + box.width)), bottom = Math.max(...created.map(({ box }) => box.y + box.height));
      const dx = Math.max(-x, Math.min(0, contentWidth(document) - right)), dy = Math.max(-y, Math.min(0, band.height - bottom));
      created = created.map((element) => ({ ...element, box: { ...element.box, x: element.box.x + dx, y: element.box.y + dy } }));
    }
    commit({
      ...document,
      bands: document.bands.map((item) =>
        item.id === band.id ? { ...item, elements: [...item.elements, ...created] } : item,
      ),
    });
    selectIds([created[0]!.id]);
    setSelectedBand(band.id);
    return created[0]!.id;
  };

  const drawObject = ({ band, x, y, size }: Drawn) => {
    const type = tool === "select" || tool === "hand" ? null : tool;
    setTool("select");
    canvasRef.current?.focus({ preventScroll: true });
    if (!type) return;
    const grid = (value: number) => snapToGrid ? Math.round(value) : Math.round(value * 10) / 10;
    const id = addElement(type, { x: grid(x), y: grid(y), bandId: band, size: size && { width: grid(size.width), height: grid(size.height) } });
    if (type === "text" && id) setEditingId(id);
    if (type === "image" && id) pickPicture({ replace: id });
  };
  const applyColor = (color: string) => { if (colorTarget && !colorTarget.disabled) patchSelectionProps(colorPatch(selectedElements, colorTarget.id, color)); };
  const applyPreset = (preset: string) => { if (STYLE_PRESETS[preset]) patchSelectionProps(STYLE_PRESETS[preset]); };
  const saveStyle = (name: string) => {
    if (!document || !selected) return;
    patchDocument({ styleTokens: withStyles(document, [...savedStyles(document).filter((style) => style.name !== name), { name, props: styleOf(selected) }]) });
  };
  const changePieces = (next: Piece[]) => {
    if (!keepPieces(next)) { setMessage(tr("piecesFull")); keepPieces(pieces); return; }
    setPieces(next);
  };
  const insertPiece = ({ objects }: Piece) => {
    if (!document) return;
    const result = pasteObjects(document, objects, Date.now().toString(36), document.bands.find((band) => band.id === selectedBand)?.id, 0);
    if (result.refused) { setMessage(tr("sectionTooSmall")); return; }
    commit(result.document);
    setOpenGroup(null);
    selectIds(result.ids);
    setMessage("");
  };

  const removeElement = () => {
    if (!document || selectedIds.length === 0) return;
    if (hasDeleteLock) {
      setMessage(tr("deletionLocked"));
      return;
    }
    commit({
      ...document,
      bands: document.bands.map((band) => ({
        ...band,
        elements: band.elements.filter((element) => !selectedIds.includes(element.id)),
      })),
    });
    selectIds([]);
  };

  const duplicateSelected = () => {
    if (!document || !selectedElements.length) return;
    const copies = copyObjects(document, selectedIds, Date.now().toString(36));
    setMessage(copies.refused ? tr("sectionTooSmall") : "");
    if (copies.refused) return;
    commit(copies.document);
    selectIds(copies.ids);
  };

  const copySelected = (clipboard?: DataTransfer | null) => {
    if (!document || !selectedIds.length) return false;
    holdObjects("report", copiedObjects(document, selectedIds), clipboard);
    return true;
  };
  const pasteSelected = (clipboard?: DataTransfer | null) => {
    const copied = heldObjects<CopiedObject[]>("report", clipboard);
    if (!document || !copied) return false;
    // Repeated pastes step away from each other instead of piling up.
    pasted.current = { value: copied, count: pasted.current.value === copied ? pasted.current.count + 1 : 1 };
    const band = document.bands.find((item) => item.id === selectedBand);
    const result = pasteObjects(document, copied, Date.now().toString(36), band?.id, COPY_OFFSET_MM * pasted.current.count);
    if (result.refused) { setMessage(tr("sectionTooSmall")); return true; }
    commit(result.document);
    setOpenGroup(null);
    selectIds(result.ids);
    setMessage("");
    return true;
  };
  /** First everything in the current section, then everything on the page. */
  const selectAll = () => {
    if (!document) return;
    const owner = document.bands.find((band) => band.id === selectedBand && band.elements.length);
    const inside = owner?.elements.map((element) => element.id) ?? [];
    const complete = inside.length > 0 && inside.every((id) => selectedIds.includes(id));
    setOpenGroup(null);
    selectIds(owner && !complete ? inside : document.bands.flatMap((band) => band.elements.map((element) => element.id)));
  };
  const setLocked = (locked: boolean) => patchSelectionProps({ layoutLocked: locked || undefined });

  const beginDrag = (element: ReportElement, event: React.PointerEvent) => {
    if (!document || editingId || !event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    const grouped = element.groupId && element.groupId !== openGroup
      ? document.bands
          .flatMap((band) => band.elements)
          .filter((candidate) => candidate.groupId === element.groupId)
          .map((candidate) => candidate.id)
      : [element.id];
    const chosen = additive
      ? selectedIds.includes(element.id)
        ? selectedIds
        : [...selectedIds, ...grouped]
      : selectedIds.includes(element.id)
        ? selectedIds
        : grouped;
    const ids = movableIds(document, chosen);
    // A press on a locked object selects it, but does not pull the others along.
    if (!ids.includes(element.id)) return;
    const bandId = document.bands.find((band) => band.elements.includes(element))!.id;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      target,
      snapshot: document,
      next: document,
      ids,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      dy: 0,
      bandId,
      frame: unionBox(boxesFrom(document, ids, bandId)),
      targets: snapTargets(document, ids, bandId),
    };
  };

  const beginResize = (bandId: string, handle: Handle, event: React.PointerEvent) => {
    if (!document || editingId || !event.isPrimary || event.button !== 0 || !movable.length) return;
    event.stopPropagation();
    event.preventDefault();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const boxes = boxesFrom(document, movable, bandId), frame = unionBox(boxes);
    resizeRef.current = {
      pointerId: event.pointerId,
      target,
      snapshot: document,
      next: document,
      ids: movable,
      bandId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      frame,
      limits: smallestFrame(boxes, frame, MIN_ELEMENT_MM),
      targets: snapTargets(document, movable, bandId),
    };
  };

  /** Puts pictures in the report: one in an image object that is there, or each in a new object with the shape of the picture. */
  const placePictures = async (files: File[], place: PicturePlace) => {
    if (!files.length) return;
    const replacing = "replace" in place;
    const generation = replacing ? ++imageReadGeneration.current : 0;
    const pictures: Picture[] = [], problems = new Set<PictureError>();
    for (const file of replacing ? files.slice(0, 1) : files) {
      const picture = await readPicture(file);
      if (typeof picture === "string") problems.add(picture);
      else pictures.push(picture);
    }
    const current = imageDocumentRef.current;
    if (!current || currentSampleKey.current !== sampleKey || replacing && imageReadGeneration.current !== generation) return;
    setErrors([...problems].map((problem) => tr(problem)));
    if (!pictures.length) return;
    const added: ReportElement[] = [];
    let bands: ReportBand[], owner: ReportBand | undefined;
    if (replacing) {
      const { src, name } = pictures[0]!;
      const target = current.bands.flatMap((band) => band.elements).find((element) => element.id === place.replace);
      if (target?.type !== "image" || target.props.contentLocked === true) return;
      const path = imagePath(target);
      if (path) {
        // The data gives this picture, so the file becomes its sample.
        const sample = readSample(currentSample.current);
        if (!sample) setErrors([tr("fixSampleData")]);
        else if (!canHoldSample(path)) setErrors([tr("imageFromDataFixed")]);
        else { updateSample(JSON.stringify(withSampleValue(sample, path, src), null, 2)); setMessage(tr("imageSampleSet").replace("{path}", path)); }
        return;
      }
      bands = current.bands.map((band) => ({ ...band, elements: band.elements.map((element) => element === target
        ? { ...element, props: { ...element.props, src, alt: place.keepAlt ? element.props.alt || name : name } } : element) }));
    } else {
      owner = current.bands.find((band) => band.id === place.bandId) ?? current.bands[0];
      if (!owner) return;
      const stamp = Date.now().toString(36);
      const room = { width: contentWidth(current), height: owner.height };
      for (const [index, { src, name, width, height }] of pictures.entries()) {
        added.push({ id: `el-image-${stamp}-${index}`, type: "image", props: { src, alt: name, ...defaultWrap() },
          box: freePictureBox({ width: width / MM_TO_PX, height: height / MM_TO_PX }, { x: place.x ?? 8, y: place.y ?? 8 }, room, [...owner.elements, ...added].map(({ box }) => box)) });
      }
      bands = current.bands.map((band) => band === owner ? { ...band, elements: [...band.elements, ...added] } : band);
    }
    const next = { ...current, bands };
    // A larger file cannot be saved, so the picture is refused while there is still a choice.
    if (new Blob([JSON.stringify(next, null, 2)]).size > DEFAULT_LIMITS.maxBytes) { setErrors([tr("imageReportFull")]); return; }
    latestCommit.current(next);
    setMessage(pictures.some((picture) => picture.reduced) ? tr("imageReduced") : "");
    if (owner) { setOpenGroup(null); setSelectedBand(owner.id); selectIds(added.map((element) => element.id)); }
    newPicture.current = added.at(-1)?.id ?? null;
  };
  const pickPicture = (place: PicturePlace) => {
    if (!pictureInput.current) return;
    picturePlace.current = place;
    pictureInput.current.multiple = !("replace" in place);
    pictureInput.current.click();
  };
  const dropPictures = (event: React.DragEvent) => {
    const target = event.target as HTMLElement, files = [...event.dataTransfer.files];
    const band = target.closest<HTMLElement>(".rs-band"), bandId = band?.dataset.bandId;
    const empty = document?.bands.flatMap((item) => item.elements).find((element) => element.id === target.closest<HTMLElement>(".rs-el-image")?.dataset.id && (!element.props.src || imagePath(element)));
    if (empty && files.length === 1) { selectIds([empty.id]); void placePictures(files, { replace: empty.id }); return; }
    const from = band?.getBoundingClientRect();
    void placePictures(files, from ? { bandId, x: Math.round((event.clientX - from.left) / scale), y: Math.round((event.clientY - from.top) / scale) } : { bandId: selectedBand ?? undefined });
  };

  const importData = async (file: File | undefined) => {
    if (!file) return;
    const generation = ++importGeneration.current;
    setSampleCheck(null);
    setSampleError("");
    if (file.size > 2 * 1024 * 1024) {
      setSampleError(tr("importSizeError"));
      return;
    }
    const isCurrent = () => currentSampleKey.current === sampleKey && generation === importGeneration.current;
    try {
      const tableBound = document?.bands
        .flatMap((band) => band.elements)
        .find(
          (element) =>
            element.type === "table" && typeof element.bindings?.path === "string",
        );
      const dataset = (importDataset || null) ??
        (selected?.type === "table" && typeof selected.bindings?.path === "string"
          ? String(selected.bindings.path).split(".")[0]
          : null) ??
        (tableBound ? String(tableBound.bindings?.path).split(".")[0] : null) ??
        document?.datasets[0]?.id ??
        "data";

      const current = parseSampleData();
      if (!current.valid) return;
      const existing = current.data ?? {};

      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const { readWorkbook } = await import("./read-workbook");
        const sheets = await readWorkbook(file);
        if (isCurrent()) setPendingImport({ key: sampleKey, dataset, sheets });
        return;
      }
      const text = await file.text();
      if (!isCurrent()) return;
      let imported: Record<string, unknown>;
      if (file.name.toLowerCase().endsWith(".json")) {
        const parsed = parseUniqueJson(text.replace(/^\uFEFF/, ""));
        if (Array.isArray(parsed)) {
          imported = { [dataset]: parsed };
        } else if (parsed && typeof parsed === "object") {
          const object = parsed as Record<string, unknown>;
          imported = object;
        } else {
          throw new Error(tr("sampleInvalid"));
        }
      } else {
        const delimiter = file.name.toLowerCase().endsWith(".tsv") ? "\t" : ",";
        if (reviewImport) {
          const parsed = parseCsv(text, 5000, delimiter);
          if (parsed.headers.length > 100) throw new Error("Mapped imports support up to 100 columns.");
          setPendingImport({ key: sampleKey, dataset, sheets: [{ name: file.name, ...parsed }] });
          return;
        }
        imported = { [dataset]: csvToRecords(text, 5000, delimiter) };
      }
      const result = validateSampleData(imageDocumentRef.current?.datasets ?? [], imported);
      if (result.count) {
        setSampleCheck({ key: sampleKey, text: sampleJson, result });
        setSampleError(tr("importInvalidTypes"));
        return;
      }
      const merged = { ...existing, ...imported };
      updateSample(JSON.stringify(merged, null, 2));
      setSampleError("");
      setMessage(tr("dataImported").replace("{dataset}", dataset));
    } catch (error) {
      if (isCurrent()) setSampleError(error instanceof Error ? error.message : tr("sampleInvalid"));
    }
  };

  const importReportSections = async (input: HTMLInputElement, kind: "pdf" | "pdf-text" | "native") => {
    const selectedFile = input.files?.[0];
    input.value = "";
    if (!selectedFile || !document) return;
    const key = sampleKey;
    setBusy(true);
    setErrors([]);
    setMessage("");
    try {
      if (selectedFile.size > 5 * 1024 * 1024) throw new Error(tr("sectionFileSize"));
      let next: ReportDocumentV1;
      if (kind !== "native") {
        const { readPdf } = await import("./read-pdf");
        next = appendPdfPages(document, await readPdf(selectedFile, kind === "pdf-text" ? "text" : "image"), selectedFile.name);
      } else {
        const source = parseUniqueJson((await selectedFile.text()).replace(/^\uFEFF/, ""));
        const sourceCheck = await request<{ ok: boolean; errors: Issue[] }>(token, "reports/validate", { document: source });
        if (!sourceCheck.ok) throw new Error(issues(sourceCheck.errors)[0] ?? tr("sampleInvalid"));
        next = appendReportSections(document, source as ReportDocumentV1);
      }
      if (currentSampleKey.current !== key || imageDocumentRef.current !== document) return;
      const check = await request<{ ok: boolean; errors: Issue[] }>(token, "reports/validate", { document: next });
      if (!check.ok) throw new Error(issues(check.errors)[0] ?? tr("sampleInvalid"));
      if (currentSampleKey.current !== key || imageDocumentRef.current !== document) return;
      commit(next);
      selectIds([]);
      setSelectedBand(next.bands[document.bands.length]?.id ?? null);
      setMessage(tr(kind === "pdf-text" ? "pdfTextImported" : kind === "pdf" ? "pdfImported" : "subreportImported"));
    } catch (error) {
      if (currentSampleKey.current === key) setErrors([(error as Error).message]);
    } finally {
      setBusy(false);
    }
  };

  const onCanvasKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // The text editor on the page handles its own keys.
    if (isTyping(event.target)) return;
    if (event.key === "Escape" && !dragRef.current && !resizeRef.current && !marquee) {
      const group = openGroup;
      setOpenGroup(null);
      // One level at a time: from an object to its group, then to nothing.
      selectIds(group ? document?.bands.flatMap((band) => band.elements).filter((element) => element.groupId === group).map((element) => element.id) ?? [] : []);
      return;
    }
    if (!selected) return;
    const step = event.shiftKey ? 5 : 1;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removeElement();
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move || nothingMoves) return;
    event.preventDefault();
    if (event.altKey) {
      const delta: Record<string, Partial<ReportElement["box"]>> = {
        ArrowLeft: { width: Math.max(2, selected.box.width - step) },
        ArrowRight: { width: selected.box.width + step },
        ArrowUp: { height: Math.max(2, selected.box.height - step) },
        ArrowDown: { height: selected.box.height + step },
      };
      const patch = delta[event.key];
      if (patch) patchElementBox(patch);
      return;
    }
    const next = offsetObjects(document!, movable, move[0], move[1]);
    if (next !== document) commit(next);
  };

  useEffect(() => {
    if (tab !== "design" || !document) {
      setOverflowCount(0);
      return;
    }
    const frame = requestAnimationFrame(() => {
      const node = canvasRef.current;
      if (!node) return;
      let count = 0;
      node.querySelectorAll(".rs-el").forEach((element) => {
        const box = element as HTMLElement;
        // Lines around an object never get wider than their room, so only their height counts.
        if (box.scrollHeight > box.clientHeight + 1 || !box.querySelector(".rs-line") && box.scrollWidth > box.clientWidth + 1) {
          count += 1;
        }
      });
      setOverflowCount(count);
    });
    return () => cancelAnimationFrame(frame);
  }, [document, tab, zoom]);

  // A newly opened report shows its full width until its zoom is changed. Zoom keeps the toolbar's 10% steps and never enlarges.
  const openedKey = document ? JSON.stringify([openedRoot, file]) : "";
  useLayoutEffect(() => {
    const remembered = openedKey ? rememberedZoom(openedKey) : undefined;
    if (typeof remembered === "number") { setZoom(remembered); return; }
    const canvas = canvasRef.current;
    if (!openedKey || !document || !canvas) return;
    const style = getComputedStyle(canvas);
    const available = canvas.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (available > 0) setZoom(Math.min(1, Math.max(0.5, Math.floor((available / (document.page.width * MM_TO_PX)) * 10 + 1e-6) / 10)));
  }, [openedKey]);
  const changeZoom = (value: number) => {
    const next = Math.max(0.5, Math.min(1.6, Math.round(value * 10) / 10));
    setZoom(next);
    if (openedKey) rememberZoom(openedKey, next);
  };

  /** The largest 10% step that shows the whole page. */
  const fitPage = () => {
    const canvas = canvasRef.current;
    if (!canvas || !scrollArea || !document) return;
    const style = getComputedStyle(canvas);
    const width = scrollArea.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = scrollArea.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    changeZoom(Math.floor(Math.min(width / (document.page.width * MM_TO_PX), height / (document.page.height * MM_TO_PX)) * 10 + 1e-6) / 10);
  };
  useCanvasView(scrollArea, ".rs-page", (direction) => changeZoom(zoom + direction / 10), tool === "hand");
  useDrawing(scrollArea, tool !== "select" && tool !== "hand", {
    page: () => canvasRef.current, bandSelector: ".rs-band", bandKey: "bandId", scale: MM_TO_PX * zoom, show: setMarquee, done: drawObject,
  });

  useEffect(() => {
    const finishGesture = () => { setGuides(null); setDropTarget(null); };
    const sectionAt = (event: PointerEvent) => {
      const sections = [...(canvasRef.current?.querySelectorAll<HTMLElement>(".rs-band") ?? [])].map((node) => ({ id: node.dataset.bandId!, rect: node.getBoundingClientRect() }));
      return { sections, over: sections.find(({ rect }) => event.clientY >= rect.top && event.clientY < rect.bottom && event.clientX >= rect.left && event.clientX <= rect.right) };
    };
    const move = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const factor = MM_TO_PX * zoom;
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_START_PX && drag.next === drag.snapshot) return;
      const { dx, dy } = lockAxis((event.clientX - drag.startX) / factor, (event.clientY - drag.startY) / factor, event.shiftKey);
      const free = event.altKey || !snapToGrid;
      const axes: Array<"x" | "y"> = !event.shiftKey ? ["x", "y"] : dy ? ["y"] : ["x"];
      const line = free ? { dx, dy, snapped: [] } : snapMove(drag.frame, dx, dy, drag.targets, SNAP_PX / factor, axes);
      const snap = (value: number) => free ? Math.round(value * 10) / 10 : Math.round(value);
      drag.dx = line.snapped.includes("x") ? Math.round(line.dx * 1000) / 1000 : snap(dx);
      drag.dy = line.snapped.includes("y") ? Math.round(line.dy * 1000) / 1000 : snap(dy);
      // The objects may leave their section while dragging; the drop decides which one owns them.
      drag.next = followTexts(drag.snapshot, offsetObjects(drag.snapshot, drag.ids, drag.dx, drag.dy, true));
      setDocument(drag.next);
      setGuides({ bandId: drag.bandId, list: guidesFor(unionBox(boxesFrom(drag.next, drag.ids, drag.bandId)), drag.targets, line.snapped) });
      const { over } = sectionAt(event);
      const owners = drag.snapshot.bands.filter((band) => band.elements.some((element) => drag.ids.includes(element.id)));
      const target = drag.snapshot.bands.find((band) => band.id === over?.id);
      setDropTarget(target && owners.length === 1 && owners[0] !== target ? {
        bandId: target.id, x: event.clientX, y: event.clientY,
        refused: !canReceive(drag.snapshot, target, owners[0]!.elements.filter((element) => drag.ids.includes(element.id))),
      } : null);
    };
    const resize = (event: PointerEvent) => {
      const state = resizeRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const factor = MM_TO_PX * zoom;
      if (Math.hypot(event.clientX - state.startX, event.clientY - state.startY) < 2 && state.next === state.snapshot) return;
      const { frame, handle } = state;
      const free = event.altKey || !snapToGrid;
      const dx = (event.clientX - state.startX) / factor, dy = (event.clientY - state.startY) / factor;
      const line = free ? { dx, dy, snapped: [] } : snapResize(frame, handle, dx, dy, state.targets, SNAP_PX / factor);
      const snap = (value: number) => free ? Math.round(value * 10) / 10 : Math.round(value);
      const resized = resizeFrame(frame, handle, line.snapped.includes("x") ? line.dx : snap(dx), line.snapped.includes("y") ? line.dy : snap(dy),
        { ...state.limits, left: 0, top: 0, right: contentWidth(state.snapshot) });
      state.next = resizeObjects(state.snapshot, state.ids, frame, resized);
      setGuides({ bandId: state.bandId, list: guidesFor(resized, state.targets, line.snapped) });
      setDocument(state.next);
    };
    const up = (event: PointerEvent) => {
      finishGesture();
      const drag = dragRef.current;
      if (drag?.pointerId === event.pointerId) {
        dragRef.current = null;
        if (drag.next !== drag.snapshot) {
          narrowOnRelease.current = null;
          const { sections, over } = sectionAt(event);
          const owner = drag.snapshot.bands.find((band) => band.elements.some((element) => drag.ids.includes(element.id)));
          const from = sections.find(({ id }) => id === owner?.id);
          const dropped = dropObjects(drag.snapshot, drag.ids, drag.dx, drag.dy,
            over && from ? { bandId: over.id, offsetY: Math.round((from.rect.top - over.rect.top) / (MM_TO_PX * zoom) * 10) / 10 } : undefined);
          dropped.document = followTexts(drag.snapshot, dropped.document);
          setDocument(dropped.document);
          setMessage(dropped.refused ? tr("sectionTooSmall") : "");
          if (dropped.bandId) {
            setSelectedBand(dropped.bandId);
            setExpandedBands(new Set([dropped.bandId]));
          }
          if (dropped.document !== drag.snapshot) {
            setPast((entries) => [...entries.slice(-49), drag.snapshot]);
            setFuture([]);
          }
        }
      }
      if (narrowOnRelease.current) selectIds(narrowOnRelease.current);
      narrowOnRelease.current = null;
      const state = resizeRef.current;
      if (state?.pointerId === event.pointerId) {
        resizeRef.current = null;
        if (state.next !== state.snapshot) {
          setPast((entries) => [...entries.slice(-49), state.snapshot]);
          setFuture([]);
        }
      }
    };
    const cancel = (event: KeyboardEvent | PointerEvent) => {
      if ("key" in event && event.key !== "Escape") return;
      narrowOnRelease.current = null;
      finishGesture();
      const drag = dragRef.current;
      if (drag && (!("pointerId" in event) || drag.pointerId === event.pointerId)) {
        dragRef.current = null;
        if (drag.target.hasPointerCapture(drag.pointerId)) drag.target.releasePointerCapture(drag.pointerId);
        setDocument(drag.snapshot);
      }
      const state = resizeRef.current;
      if (state && (!("pointerId" in event) || state.pointerId === event.pointerId)) {
        resizeRef.current = null;
        if (state.target.hasPointerCapture(state.pointerId)) state.target.releasePointerCapture(state.pointerId);
        setDocument(state.snapshot);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointermove", resize);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("lostpointercapture", cancel);
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointermove", resize);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("keydown", cancel);
    };
  }, [zoom, snapToGrid, language]);

  useEffect(() => {
    if (mode !== "native") return;
    const blocked = (event: Event) => isTyping(event.target) || tab !== "design" || !document || !!window.document.querySelector("dialog[open]");
    const handler = (event: KeyboardEvent) => {
      const action = canvasAction(event);
      // A text field keeps its own undo and editing shortcuts; Save works everywhere.
      if (!action || action !== "save" && isTextEntry(event.target)) return;
      if (action === "save") { event.preventDefault(); if (dirty) void save(); return; }
      if (action === "undo" || action === "redo") { event.preventDefault(); if (action === "undo") undo(); else redo(); return; }
      if (blocked(event) || dragRef.current || resizeRef.current) return;
      event.preventDefault();
      if (action === "selectAll") selectAll();
      else if (action === "duplicate") duplicateSelected();
      else if (action === "group") groupSelection();
      else if (action === "ungroup") ungroupSelection();
      else if (action === "front" || action === "back") orderSelection(action === "front");
      else if (action === "fit") fitPage();
      else if (action === "actual") changeZoom(1);
      else if (selected?.type === "text" && selected.props.contentLocked !== true) setEditingId(selected.id);
    };
    const copy = (event: ClipboardEvent) => {
      // Text that is selected elsewhere in the window is what the user wants to copy.
      if (blocked(event) || window.getSelection()?.toString()) return;
      if (copySelected(event.clipboardData)) event.preventDefault();
    };
    const paste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || blocked(event)) return;
      const pictures = [...event.clipboardData?.files ?? []].filter((file) => file.type.startsWith("image/"));
      if (pictures.length) {
        const replaced = selected?.type === "image" && selected.props.contentLocked !== true && selected.id !== newPicture.current;
        void placePictures(pictures, replaced ? { replace: selected.id, keepAlt: true } : { bandId: selectedBand ?? undefined });
      } else if (!pasteSelected(event.clipboardData)) return;
      event.preventDefault();
    };
    window.addEventListener("copy", copy);
    window.addEventListener("paste", paste);
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("copy", copy);
      window.removeEventListener("paste", paste);
    };
  });

  const objectMenu = (ids: string[]): MenuEntry[] => {
    const chosen = document?.bands.flatMap((band) => band.elements).filter((element) => ids.includes(element.id)) ?? [];
    const only = chosen.length === 1 ? chosen[0] : undefined;
    const locked = chosen.length > 0 && chosen.every((element) => element.props.layoutLocked === true);
    const paste: MenuEntry = { label: tr("menuPaste"), keys: "Ctrl+V", disabled: !heldObjects("report"), run: () => { pasteSelected(); } };
    const all: MenuEntry = { label: tr("menuSelectAll"), keys: "Ctrl+A", run: selectAll };
    if (!chosen.length) return [paste, all, "-", { label: tr("menuFitPage"), keys: "Shift+1", run: fitPage }, { label: "100%", keys: "Shift+0", run: () => changeZoom(1) }];
    return [
      ...(only?.type === "text" ? [{ label: tr("menuEditText"), keys: "Ctrl+E", disabled: only.props.contentLocked === true, reason: tr("contentLocked"), run: () => setEditingId(only.id) }, "-" as const] : []),
      { label: tr("menuCopy"), keys: "Ctrl+C", run: () => { copySelected(); } },
      paste,
      { label: tr("menuDuplicate"), keys: "Ctrl+D", run: duplicateSelected },
      "-",
      { label: tr("bringFront"), keys: "Ctrl+]", run: () => orderSelection(true) },
      { label: tr("sendBack"), keys: "Ctrl+[", run: () => orderSelection(false) },
      ...(chosen.length > 1 || only?.groupId ? ["-" as const,
        { label: tr("group"), keys: "Ctrl+G", disabled: chosen.length < 2 || selectionIsGroup, run: groupSelection },
        { label: tr("ungroup"), keys: "Ctrl+Shift+G", disabled: !chosen.some((element) => element.groupId), run: ungroupSelection }] : []),
      "-",
      { label: tr(locked ? "menuUnlock" : "menuLock"), run: () => setLocked(!locked) },
      { label: tr("menuDelete"), keys: "Delete", danger: true, disabled: hasDeleteLock, reason: tr("deletionLocked"), run: removeElement },
    ];
  };
  /** Opens the menu after the click has selected its object, so every entry acts on what is shown as selected. */
  const openMenu = (event: React.MouseEvent, id?: string, bandId?: string) => {
    if (!document || editingId) return;
    event.preventDefault();
    if (isSelectionClick(event)) return;
    const element = id ? document.bands.flatMap((band) => band.elements).find((item) => item.id === id) : undefined;
    const ids = !element ? [] : selectedIds.includes(element.id) ? selectedIds
      : element.groupId && element.groupId !== openGroup ? document.bands.flatMap((band) => band.elements).filter((item) => item.groupId === element.groupId).map((item) => item.id) : [element.id];
    selectIds(ids);
    if (bandId) setSelectedBand(bandId);
    setMenuAt({ x: event.clientX, y: event.clientY, ids });
  };

  if (mode === "yrf") {
    return (
      <YrfInspector
        token={token}
        language={language}
        initialPath={yrfInitialPath}
        onExit={onExit}
        onBack={() => {
          setMode("native");
          setYrfInitialPath("");
          void loadBrowse();
        }}
      />
    );
  }

  if (!state) {
    return <div className="rs rs-loading">{tr("loading")}</div>;
  }

  const addNarrative = () => {
    if (!document) return;
    const suffix = Date.now().toString(36);
    const bandId = `band-narrative-${suffix}`;
    const elementId = `el-narrative-${suffix}`;
    const targetIndex = document.bands.findIndex((band) => band.id === selectedBand);
    const band: ReportBand = { id: bandId, kind: "detail", height: 30, elements: [{ id: elementId, type: "text", box: { x: 0, y: 0, width: Math.max(10, contentWidth(document)), height: 30 }, props: { text: language === "id" ? "Tulis narasi di sini." : "Write your narrative here.", fontSize: 9, flowText: true } }] };
    const insertAt = targetIndex >= 0 ? targetIndex + 1 : document.bands.length;
    commit({ ...document, bands: [...document.bands.slice(0, insertAt), band, ...document.bands.slice(insertAt)] });
    setSelectedBand(bandId);
    setExpandedBands((current) => new Set([...current, bandId]));
    selectIds([elementId]);
  };
  const page = document?.page;
  const watermark = document && watermarkLayout(document);
  /** One frame for the whole selection. Objects in several sections have no shared height to resize. */
  const frameBand = document?.bands.filter((band) => band.elements.some((element) => movable.includes(element.id))) ?? [];
  const frame = document && !editingId && frameBand.length === 1 ? { bandId: frameBand[0]!.id, box: unionBox(boxesFrom(document, movable, frameBand[0]!.id)) } : null;
  const scale = page ? MM_TO_PX * zoom : MM_TO_PX;
  const folderPathChanged = folder !== (state.root ?? "");
  const folderControlsBusy = busy || pickingFolder;
  const openStartFlow = async (choice: "open" | "create") => {
    setFlow(choice);
    setShowStart(false);
    if (choice === "create") setCreating(true);
    else revealReports();
    if (choice === "open") setPickingFolder(true);
    let activeFolder = state.root;
    const browseProject = choice === "open" && context === "project" && Boolean(state.context);
    if (!activeFolder && !browseProject) {
      activeFolder = await selectFolder({ useDefault: true });
    }
    if (choice === "open") {
      await chooseFolder(true, activeFolder ?? state.context);
      return;
    }
    requestAnimationFrame(() => folderPickerButton.current?.focus());
  };

  const folderFields = <>
            {state.context && state.context !== state.root && (
              <p className="rs-hint">
                {tr("projectContext")}: {state.context}
              </p>
            )}
            <div className="rs-folder-actions">
              <input
                value={folder}
                title={folder || undefined}
                aria-label={tr("folder")}
                ref={folderInput}
                disabled={folderControlsBusy}
                placeholder="/path/to/reports"
                onChange={(event) => setFolder(event.target.value)}
              />
              <button className="rs-ghost" disabled={!folder.trim() || !folderPathChanged || folderControlsBusy} onClick={() => void useFolder()}>
                {tr("useFolder")}
              </button>
              <button
                className="rs-ghost"
                ref={folderPickerButton}
                disabled={folderControlsBusy}
                onClick={() => void chooseFolder(flow === "open" && !document, state.root ?? state.context)}
              >
                {tr("openFolder")}
              </button>
              {browse?.suggestions.map((suggestion) => (
                <button
                  key={suggestion.path}
                  className="rs-ghost"
                  disabled={folderControlsBusy || !state.context}
                  onClick={() => void selectFolder({ path: `${state.context}/${suggestion.path}` })}
                >
                  {tr("useSuggestion")}: {suggestion.path}
                </button>
              ))}
            </div>
            {pickingFolder && <p className="rs-hint" role="status">{tr("folderPickerWaiting")}</p>}
            {folderError && <p className="rs-hint rs-error" role="alert">{folderError}</p>}
  </>;

  return (
    <div className="rs">
      {creating && (
        <ReportDialog label={tr("newReportDialog")} className="rs-new-report" onCancel={() => { if (!busy) setCreating(false); }}>
          <h3>{tr("newReportDialog")}</h3>
          <h4 className="ui-subhead">{tr("reportFolder")}</h4>
          {folderFields}
          <h4 className="ui-subhead">{tr("templates")}</h4>
          <p className="rs-hint">{tr("templateHint")}</p>
              <div className="rs-templates">
                {state.templates.map((template) => (
                  <button
                    key={template.id}
                    className={`rs-template ${templateId === template.id ? "on" : ""}`}
                    onClick={() => {
                      setTemplateId(template.id);
                      setStyleFamily(template.styleFamily);
                      setFilename(`${template.id}.report.json`);
                    }}
                  >
                    <strong>{template.name[language]}</strong>
                    <span>{template.description[language]}</span>
                  </button>
                ))}
              </div>
              <label className="rs-field">
                <span>{tr("styleFamily")}</span>
                <select value={styleFamily} onChange={(event) => setStyleFamily(event.target.value)}>
                  <option value="corporateNavy">Corporate Navy</option>
                  <option value="neutralFinance">Neutral Finance</option>
                  <option value="minimalMono">Minimal Monochrome</option>
                </select>
              </label>
              <label className="rs-field">
                <span>{tr("fileName")}</span>
                <input value={filename} onChange={(event) => setFilename(event.target.value)} />
              </label>
              {errors.map((entry) => <p className="rs-hint rs-error" role="alert" key={entry}>{entry}</p>)}
              <div className="rs-modal-actions">
                <button className="rs-ghost" disabled={busy} onClick={() => setCreating(false)}>{tr("cancel")}</button>
              <button className="rs-primary" disabled={!state.root || folderPathChanged || folderControlsBusy} onClick={() => void createReport()}>
                {tr("create")}
              </button>
              <button className="rs-ghost" disabled={!state.root || folderPathChanged || folderControlsBusy} onClick={() => guardUnsaved(() => { setCreating(false); setMode("yrf"); })}>
                {tr("createYrf")}
              </button>
              </div>
        </ReportDialog>
      )}
      {showStart && !document && (
        <ReportDialog label={tr("howToStart")} className="rs-start" onCancel={onExit}>
            <div className="rs-start-mark" aria-hidden="true">▤</div>
            <div className="rs-start-choices">
              <button
                className="rs-start-choice"
                aria-label={tr("openExistingReport")}
                title={tr("openExistingHint")}
                autoFocus
                onClick={() => void openStartFlow("open")}
              >
                <span className="rs-start-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>
                </span>
                <strong>{tr("openExistingReport")}</strong>
              </button>
              <button
                className="rs-start-choice"
                aria-label={tr("createNewReport")}
                title={tr("createNewHint")}
                onClick={() => void openStartFlow("create")}
              >
                <span className="rs-start-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 5v14M5 12h14"/></svg>
                </span>
                <strong>{tr("createNewReport")}</strong>
              </button>
            </div>
        </ReportDialog>
      )}
      {pendingExport && (
        <ReportDialog label={tr("exportWarningsTitle")} onCancel={() => setPendingExport(null)}>
          <h3>{tr("exportWarningsTitle")}</h3>
          <p>{tr("exportWarningsIntro")}</p>
          <ul>{pendingExport.warnings?.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
          <div className="rs-modal-actions">
            <button className="rs-ghost" autoFocus onClick={() => setPendingExport(null)}>{tr("cancel")}</button>
            <button className="rs-ghost" onClick={() => {
              setPendingExport(null);
              requestAnimationFrame(() => exportFormatInput.current?.focus());
            }}>{tr("chooseExportFormat")}</button>
            <button className="rs-primary" onClick={() => { downloadReport(pendingExport); setPendingExport(null); }}>
              {tr("downloadReport")}
            </button>
          </div>
        </ReportDialog>
      )}
      <header className="rs-bar">
        <button className="rs-ghost" onClick={() => guardUnsaved(onExit)}>
          ← {tr(context === "project" ? "backToProject" : "back")}
        </button>
        <strong className="rs-brand">{tr("workspace")}</strong>
        <ReportHelp language={language} />
        {document && (
          <input
            className="rs-title-input"
            aria-label={tr("reportTitle")}
            value={document.title}
            onChange={(event) => patchDocument({ title: event.target.value })}
          />
        )}
        <div className="rs-bar-actions">
          <IconButton icon="panel-left" label={tr("toggleLeftPanel")} pressed={panels.left} onClick={() => panels.setLeft(!panels.left)} />
          <IconButton icon="panel-right" label={tr("toggleRightPanel")} pressed={panels.right} onClick={() => panels.setRight(!panels.right)} />
          {document && <span className={`rs-dirty ${dirty ? "on" : ""}`}>{dirty ? tr("unsaved") : tr("saved")}</span>}
          <IconButton icon="undo" label={tr("undo")} title={`${tr("undo")} (Cmd/Ctrl+Z)`} disabled={!past.length || busy} onClick={undo} />
          <IconButton icon="redo" label={tr("redo")} title={`${tr("redo")} (Cmd/Ctrl+Shift+Z)`} disabled={!future.length || busy} onClick={redo} />
          <div className="rs-tabs">
            <button className={tab === "design" ? "on" : ""} onClick={() => { setTab("design"); panels.revealCanvas(); }}>
              {tr("design")}
            </button>
            <button
              className={tab === "code" ? "on" : ""}
              onClick={() => {
                if (!codeEdited) {
                  setCodeText(document ? JSON.stringify(document, null, 2) : "");
                }
                setCodeErrors([]);
                setCodeTarget(selectedId ? { id: selectedId } : null);
                setTab("code");
                panels.revealCanvas();
              }}
            >
              {tr("code")}
            </button>
            <button className={tab === "preview" ? "on" : ""} onClick={() => void refreshPreview()}>
              {tr("preview")}
            </button>
          </div>
          <select
            className="rs-export-select"
            ref={exportFormatInput}
            aria-label={tr("export")}
            value={exportFormat}
            onChange={(event) => setExportFormat(event.target.value as "pdf" | "csv" | "html" | "xlsx" | "docx")}
          >
            <option value="pdf">PDF</option>
            <option value="csv">CSV</option>
            <option value="html">HTML</option>
            <option value="xlsx">XLSX</option>
            <option value="docx">DOCX</option>
          </select>
          <button className="rs-ghost" disabled={!document || busy} onClick={() => void exportDocument()}>
            {tr("export")}
          </button>
          <button className="rs-primary" disabled={!document || !dirty || busy} onClick={() => void save()}>
            {tr("save")}
          </button>
        </div>
      </header>

      <div
        className={`ui-frame ${panels.left ? "left-open" : ""}`}
        style={{ ["--ui-left" as string]: `${leftWidth}px`, ["--ui-right" as string]: `${rightWidth}px` }}
      >
        <aside className={`ui-panel left rs-left ${panels.left ? "" : "folded"}`}>
          <PanelTabs label={tr("toolsPanel")} folded={!panels.left} value={activeTab}
            tabs={LEFT_TABS.filter((id) => document || id === "files").map((id) => ({ id, label: tr(TAB_NAMES[id][0]), icon: TAB_NAMES[id][1] }))}
            onChange={(id) => { setLeftTab(id); panels.setLeft(true); }} />
          {panels.left && <div className="ui-panel-body" role="tabpanel" aria-label={tr(TAB_NAMES[activeTab][0])}>
          {activeTab === "files" && <>
          {!creating && <Section id="report-folder" title={tr("reportFolder")}>{folderFields}</Section>}
          <Section id="report-files" title={tr("reports")} actions={
            <IconButton icon="refresh" label={tr("refresh")} disabled={busy || (!state.root && !state.context)} onClick={() => void loadBrowse(!state.root)} />}>
            <button type="button" className="ui-button" onClick={() => { setErrors([]); setCreating(true); }}>{tr("newReportDialog")}</button>
            <input
              className="rs-search"
              ref={reportSearchInput}
              aria-label={tr("searchReports")}
              placeholder={tr("searchReports")}
              value={reportSearch}
              onChange={(event) => setReportSearch(event.target.value)}
            />
            {(() => {
              const entries = (browse?.entries ?? []).filter((entry) =>
                entry.path.toLowerCase().includes(reportSearch.toLowerCase()),
              );
              if (entries.length === 0) {
                if (browseFailed) return <p className="rs-hint rs-error" role="alert">{tr("reportListLoadFailed")}</p>;
                if (!browse) return null;
                return <p className="rs-hint">{reportSearch ? tr("noResults") : tr("noReports")}</p>;
              }
              return (
                <>
                  <p className="rs-hint">
                    {tr("resultsCount").replace("{count}", String(entries.length))}
                  </p>
                  <ul className="ui-tree rs-files">
                    {entries.map((entry) => (
                      <li key={entry.absolute}><div className="ui-tree-row">
                        <button type="button" className="ui-tree-name" title={entry.path} aria-current={file === entry.path || undefined} disabled={pickingFolder}
                          onClick={() => guardUnsaved(() => { void openEntry(entry); })}>
                          <Icon name="file" size={15} /><span>{entry.path}</span><small>{entry.kind === "yrf" ? "YRF" : "JSON"}</small>
                        </button>
                      </div></li>
                    ))}
                  </ul>
                </>
              );
            })()}
            {browse?.truncated && <p className="rs-hint">{tr("truncated")}</p>}
          </Section>
          </>}

          {activeTab === "data" && document && <>
          <Section id="report-sample" title={tr("sampleData")}>
            <p className="rs-hint">{tr("sampleHint")}</p>
            <textarea
              aria-label={tr("sampleData")}
              className="rs-data"
              rows={6}
              spellCheck={false}
              disabled={!sampleKey}
              placeholder='{"lines": [{"description": "Contoh", "amount": 1000}]}'
              value={sampleJson}
              onChange={(event) => updateSample(event.target.value)}
              onBlur={() => parseSampleData()}
            />
            {sampleError && <p className="rs-hint rs-error">{sampleError}</p>}
            {document?.datasets.some(dataset => sampleFieldRules(dataset).some(rule => rule.type || rule.required)) && (
              <button className="rs-ghost" disabled={!sampleKey} onClick={checkSampleData}>{tr("sampleTypeCheck")}</button>
            )}
            {document && rulesDataset && <DatasetRules key={rulesDataset.id} dataset={rulesDataset} tr={tr}
              onChange={updated => {
                setSampleCheck(null);
                commit({ ...document, datasets: document.datasets.map(dataset => dataset.id === updated.id ? updated : dataset) });
              }} />}
            {sampleCheck?.key === sampleKey && sampleCheck.text === sampleJson && <SampleIssues result={sampleCheck.result} tr={tr} />}
            {!!document?.datasets.length && (
              <label className="rs-field">
                <span>{tr("importDataset")}</span>
                <select value={importDataset} onChange={event => setImportDataset(event.target.value)}>
                  <option value="">{tr("automatic")}</option>
                  {document.datasets.map(dataset => <option key={dataset.id} value={dataset.id}>{dataset.id}</option>)}
                </select>
              </label>
            )}
            <div className="rs-row-actions">
              <button className="rs-ghost" disabled={!sampleKey} onClick={() => csvInputRef.current?.click()}>
                {tr("importData")}
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,.tsv,.json,text/csv,text/tab-separated-values,application/json"
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  void importData(file);
                }}
              />
              <button className="rs-ghost" disabled={!sampleKey} onClick={() => workbookInput.current?.click()}>
                {tr("importWorkbook")}
              </button>
              <input ref={workbookInput} type="file" accept=".xlsx" hidden onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void importData(file);
              }} />
            </div>
            <label className="rs-check">
              <input type="checkbox" checked={reviewImport} disabled={!sampleKey} onChange={event => setReviewImport(event.target.checked)} />
              {tr("reviewImport")}
            </label>
            {sampleSchema && (
              <p className="rs-hint">
                {tr("schemaPreview")}: {sampleSchema}
              </p>
            )}
          </Section>
          <Section id="report-parameters" title={tr("parameters")}>
            <ReportParameters document={document} tr={tr} onChange={patchDocument} />
          </Section>
          <Section id="report-links" title={tr("linkedReports")} open={false}>
            <LinkedReports document={document} tr={tr} onChange={patchDocument}
              onArguments={(link) => setLinkArgumentEdit({ link, text: JSON.stringify(document.linkedReportArguments?.[link] ?? {}, null, 2), invalid: false })} />
          </Section>
          </>}

          {activeTab === "add" && document && <>
              {(
                [
                  [
                    "paletteBasic",
                    [
                      ["text", "addText", "text"],
                      ["field", "addField", "field"],
                      ["image", "imageAdd", "image"],
                      ["pageNumber", "addPageNumber", "pageNumber"],
                      ["printDate", "addPrintDate", "field"],
                      ["words", "addWords", "text"],
                    ],
                  ],
                  [
                    "paletteLayout",
                    [
                      ["form", "addForm", "form"],
                      ["rect", "addBox", "box"],
                      ["line", "addLine", "line"],
                      ["watermark", "addWatermark", "text"],
                    ],
                  ],
                  ["paletteSignature", [["signature2", "signature2", "signature"], ["signature3", "signature3", "signature"], ["signature4", "signature4", "signature"]]],
                  ["paletteData", [["table", "addTable", "table"], ["chart", "addChart", "chart"], ["barcode", "addBarcode", "field"], ["imageData", "addImageData", "image"]]],
                ] as const
              ).map(([group, items]) => (
                <Section id={`add-${group}`} title={tr(group)} key={group}>
                  <div className="ui-palette rs-palette">
                    {items.map(([type, label, icon]) => (
                      <button
                        key={type}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/rs-element", type);
                          event.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => { if (type === "image") pickPicture({ bandId: selectedBand ?? undefined }); else addElement(type); }}
                      >
                        <PaletteIcon name={icon} />
                        <span>{tr(label)}</span>
                      </button>
                    ))}
                  </div>
                </Section>
              ))}
              <p className="ui-hint rs-palette-note">{tr("paletteHint")}</p>
            <Section id="add-pieces" title={tr("pieces")}>
              <SavedItems tr={tr} label={tr("pieces")} empty={tr("piecesEmpty")} useLabel="pieceUse" names={pieces.map((piece) => piece.name)}
                disabled={false} saveDisabled={!selectedIds.length} onUse={(index) => insertPiece(pieces[index]!)}
                onSave={(name) => changePieces([...pieces.filter((piece) => piece.name !== name), { name, objects: copiedObjects(document, selectedIds) }])}
                onRemove={(index) => changePieces(pieces.filter((_, at) => at !== index))} />
            </Section>
            <Section id="add-sections" title={tr("insertSections")}>
              <button type="button" className="ui-button" title={tr("narrativeHint")} onClick={addNarrative}>{tr("addNarrative")}</button>
              <p className="rs-hint">{tr("insertSectionsHint")}</p>
              <div className="rs-row-actions">
                <button className="rs-ghost" disabled={busy} onClick={() => pdfInput.current?.click()}>{tr("importPdf")}</button>
                <button className="rs-ghost" disabled={busy} onClick={() => pdfTextInput.current?.click()}>{tr("importPdfText")}</button>
                <button className="rs-ghost" disabled={busy} onClick={() => subreportInput.current?.click()}>{tr("importSubreport")}</button>
              </div>
              <input ref={pdfInput} type="file" accept=".pdf" hidden onChange={event => void importReportSections(event.currentTarget, "pdf")} />
              <input ref={pdfTextInput} type="file" accept=".pdf,application/pdf" hidden onChange={event => void importReportSections(event.currentTarget, "pdf-text")} />
              <input ref={subreportInput} type="file" accept=".report.json" hidden onChange={event => void importReportSections(event.currentTarget, "native")} />
            </Section>
          </>}

          {activeTab === "layers" && document && <ReportLayers document={document} tr={tr} selectedIds={selectedIds} selectedBand={selectedBand}
            expanded={expandedBands}
            onExpand={(bandId, open) => setExpandedBands((current) => {
              const next = new Set(current);
              if (open) next.add(bandId);
              else next.delete(bandId);
              return next;
            })}
            onSelect={(ids, bandId) => { selectIds(ids); setSelectedBand(bandId); }}
            onSelectBand={(bandId) => { selectIds([]); setSelectedBand(bandId); setExpandedBands((current) => new Set([...current, bandId])); }}
            onMoveBand={moveBand} onMoveLayer={moveLayer} onMoveToEdge={(_bandId, id, front) => orderSelection(front, [id])}
              onMenu={(event, id, bandId) => openMenu(event, id, bandId)} />}
          </div>}
        </aside>
        {panels.left && <PanelResizer side="left" label={tr("resizeLeftPanel")} width={leftWidth} onResize={setLeftWidth} />}

        <main className="ui-canvas rs-canvas-wrap">
          {!document ? (
            showStart ? null : (
              <div className="rs-empty">
                <p className="rs-hint">
                  {flow === "open" && (state.root || browse?.entries.length)
                    ? tr("selectReportFromList")
                    : tr(state.root ? "templateHint" : "chooseFolderFirst")}
                </p>
              </div>
            )
          ) : tab === "code" ? (
            <div className="rs-code">
              <div className="rs-code-head">
                <span>{tr("codeHint")} {codeLine !== null && <strong>{tr("codeLine").replace("{line}", String(codeLine))}</strong>}</span>
                <button className="rs-primary" onClick={() => void applyCode()}>
                  {tr("applyCode")}
                </button>
              </div>
              <textarea
                className="rs-code-area"
                ref={codeArea}
                aria-label={tr("code")}
                wrap="off"
                spellCheck={false}
                value={codeText}
                onChange={(event) => {
                  setCodeText(event.target.value);
                  setCodeEdited(true);
                  setCodeLine(null);
                }}
              />
              {codeErrors.map((entry) => (
                <p key={entry} className="rs-hint rs-error">
                  {entry}
                </p>
              ))}
            </div>
          ) : tab === "preview" ? (
            <div className="rs-preview">
              <div className="rs-preview-head">
                <span>{tr("previewHint")}</span>
                <button onClick={() => void refreshPreview()}>{tr("refreshPreview")}</button>
              </div>
              <iframe title="report-preview" sandbox="" srcDoc={previewHtml} />
            </div>
          ) : (
            <>
              <ToolStrip word={tr} tools={["select", "text", "rect", "line", "image", "hand"]} value={tool} onChange={setTool} onColor={(color) => { rememberColor(color); applyColor(color); }} />
              <div className="rs-toolbar">
                <button
                  className={`rs-ghost ${snapToGrid ? "on" : ""}`}
                  aria-pressed={snapToGrid}
                  title={tr("snapHint")}
                  onClick={() => setSnapToGrid((value) => !value)}
                >
                  {tr("snap")}
                </button>
                <button type="button" className="rs-ghost" aria-label={tr("zoomOut")} disabled={zoom <= 0.5} onClick={() => changeZoom(zoom - 0.1)}>−</button>
                <label>
                  {tr("zoom")}
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.1}
                    value={zoom}
                    onChange={(event) => changeZoom(Number(event.target.value))}
                  />
                  <span>{Math.round(zoom * 100)}%</span>
                </label>
                <button type="button" className="rs-ghost" aria-label={tr("zoomIn")} disabled={zoom >= 1.6} onClick={() => changeZoom(zoom + 0.1)}>+</button>
                <button type="button" className={`rs-ghost ${showGrid ? "on" : ""}`} aria-pressed={showGrid} onClick={() => setShowGrid((value) => !value)}>{tr("showGrid")}</button>
                <button type="button" className={`rs-ghost ${showRuler ? "on" : ""}`} aria-pressed={showRuler} onClick={() => setShowRuler((value) => !value)}>{tr("showRuler")}</button>
                {page && <span className="rs-hint">{page.size} · {page.width} × {page.height} {document.units}</span>}
                <span className="rs-hint">{file}</span>
              </div>
              <div className="rs-canvas-scroll" ref={setScrollArea}
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes("Files")) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "copy";
                  const bandId = (event.target as HTMLElement).closest<HTMLElement>(".rs-band")?.dataset.bandId;
                  setDropTarget((shown) => shown?.bandId === bandId ? shown : bandId ? { bandId, refused: false, x: 0, y: 0 } : null);
                }}
                onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null); }}
                onDrop={(event) => {
                  if (!event.dataTransfer.types.includes("Files")) return;
                  event.preventDefault();
                  setDropTarget(null);
                  dropPictures(event);
                }}
              >
              <div
                className="rs-canvas"
                ref={canvasRef}
                tabIndex={0}
                {...canvasTab}
                onKeyDown={onCanvasKeyDown}
                onContextMenu={(event) => openMenu(event, undefined, (event.target as HTMLElement).closest<HTMLElement>(".rs-band")?.dataset.bandId)}
                onMouseDown={(event) => {
                  const target = event.target as HTMLElement;
                  if (event.button !== 0 || target.closest(".rs-el, .rs-handle")) return;
                  const pressedBand = target.closest<HTMLElement>(".rs-band")?.dataset.bandId;
                  if (pressedBand) setSelectedBand(pressedBand);
                  setOpenGroup(null);
                  const canvas = canvasRef.current;
                  if (!canvas) return;
                  const additive = event.shiftKey || event.metaKey || event.ctrlKey;
                  if (!additive) selectIds([]);
                  dragMarquee(event, canvas, ".rs-el", setMarquee, (touched) => {
                    const ids = touched.flatMap((element) => element.dataset.id ?? []);
                    if (ids.length) selectIds(additive ? [...new Set([...selectedIds, ...ids])] : ids);
                  });
                }}
              >
                {marquee && (
                  <div
                    className="ui-marquee"
                    style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }}
                  />
                )}
                {page && (
                  <div
                    className="rs-page"
                    style={{
                      width: page.width * scale,
                      minHeight: page.height * scale,
                      ["--rs-zoom" as string]: zoom,
                      padding: `${page.margins.top * scale}px ${page.margins.right * scale}px ${page.margins.bottom * scale}px ${page.margins.left * scale}px`,
                      backgroundImage: showGrid ? "linear-gradient(to right, #94a3b855 1px, transparent 1px), linear-gradient(to bottom, #94a3b855 1px, transparent 1px)" : undefined,
                      backgroundSize: showGrid ? `${10 * scale}px ${10 * scale}px` : undefined,
                    }}
                  >
                    {showRuler && <CanvasRulers width={page.width} height={page.height} scale={scale} step={10} unit={document.units} />}
                    {bandsInPrintOrder(document.bands).map((band) => (
                      <BandView
                        key={band.id}
                        band={band}
                        locale={document.locale}
                        scale={scale}
                        selectedIds={selectedIds}
                        movable={movable}
                        frame={frame?.bandId === band.id ? frame.box : null}
                        outline={outlineId && selectedIds.length === 1 && selectedIds[0] === outlineId ? { id: outlineId, tr, onChange: (wrapPoints) => patchSelectionProps({ wrapPoints }) } : null}
                        guides={guides?.bandId === band.id ? guides.list : []}
                        drop={dropTarget?.bandId === band.id ? dropTarget.refused ? "refused" : "true" : undefined}
                        unit={document.units}
                        onMenu={(id, event) => openMenu(event, id, band.id)}
                        editingId={editingId}
                        onSelect={(id, additive) => {
                          const clicked = band.elements.find((element) => element.id === id);
                          if (openGroup && clicked?.groupId !== openGroup) setOpenGroup(null);
                          const groupIds = clicked?.groupId && clicked.groupId !== openGroup
                            ? document.bands.flatMap((item) => item.elements)
                                .filter((element) => element.groupId === clicked.groupId)
                                .map((element) => element.id)
                            : [id];
                          let next: string[];
                          narrowOnRelease.current = null;
                          if (!additive && selectedIds.includes(id) && groupIds.length < selectedIds.length) {
                            narrowOnRelease.current = groupIds;
                            return;
                          }
                          if (additive) {
                            const already = groupIds.every((entry) => selectedIds.includes(entry));
                            next = already
                              ? selectedIds.filter((entry) => !groupIds.includes(entry))
                              : [...selectedIds, ...groupIds.filter((entry) => !selectedIds.includes(entry))];
                          } else {
                            next = groupIds;
                          }
                          selectIds(next);
                          setSelectedBand(band.id);
                        }}
                        onOpen={(id) => {
                          const clicked = band.elements.find((element) => element.id === id);
                          if (clicked?.groupId && clicked.groupId !== openGroup) {
                            setOpenGroup(clicked.groupId);
                            selectIds([id]);
                            return;
                          }
                          if (!clicked || clicked.props.contentLocked === true) return;
                          if (clicked.type === "text") setEditingId(id);
                          else if (clicked.type === "image" && (!clicked.props.src || imagePath(clicked))) pickPicture({ replace: id });
                        }}
                        onCommitText={(id, value) => {
                          setEditingId(null);
                          if (!document) return;
                          commit({
                            ...document,
                            bands: document.bands.map((item) => ({
                              ...item,
                              elements: item.elements.map((element) =>
                                element.id === id
                                  ? { ...element, props: { ...element.props, text: value } }
                                  : element,
                              ),
                            })),
                          });
                        }}
                        onBeginDrag={beginDrag}
                        onResizeStart={(handle, event) => beginResize(band.id, handle, event)}
                        onDropElement={(type, x, y, bandId) =>
                          addElement(type, { x, y, bandId })
                        }
                        data={canvasData}
                        barcodeMissing={tr("barcodeMissing")}
                      />
                    ))}
                    {watermark && <div className="rs-watermark" aria-hidden="true" style={{
                      left: page.width / 2 * scale, top: page.height / 2 * scale, color: watermark.color,
                      fontSize: watermark.size * PT_TO_PX * (scale / MM_TO_PX), transform: `translate(-50%, -50%) rotate(${watermark.degrees}deg)`,
                    }}>{watermark.text}</div>}
                  </div>
                )}
              </div>
              </div>
            </>
          )}
        </main>
        {panels.right && <PanelResizer side="right" label={tr("resizeRightPanel")} width={rightWidth} onResize={setRightWidth} />}
        {panels.right && <aside className="ui-panel right rs-right" aria-label={tr("properties")}>
          <div className="ui-panel-body">
            {document && (selectedElements.length
              ? <ReportProperties key={selectedIds.join("|")} tr={tr} language={language} locale={document.locale} elements={selectedElements} spansBands={selectionSpansBands}
                  layoutLocked={nothingMoves} deleteLocked={hasDeleteLock} isGroup={selectionIsGroup} moveTargets={moveTargets}
                  sampleFields={sampleFields} data={canvasData} datasets={document.datasets.map((dataset) => dataset.id)}
                  wrap={<WrapControls tr={tr} elements={selectedElements} onProps={patchSelectionProps} onMessage={setMessage}
                    editing={outlineId === selectedId} onEditing={(on) => setOutlineId(on ? selectedId : null)}
                    texts={selectionSpansBands ? [] : document.bands.find((band) => band.elements.includes(selectedElements[0]!))?.elements.filter((element) => element.type === "text") ?? []} />}
                  onProps={patchSelectionProps} onElement={(patch) => patchSelection(() => patch)}
                  onBox={(change) => { if (!nothingMoves) patchSelection((element) => movable.includes(element.id) ? { box: { ...element.box, ...change(element) } } : {}); }}
                  onLineDirection={turnLines} onPreset={applyPreset}
                  onArrange={arrange} alignTo={alignTo} onAlignTo={setAlignTo} onGroup={groupSelection} onUngroup={ungroupSelection} onDuplicate={duplicateSelected}
                  onRemove={removeElement} onMoveToSection={moveToSection} onImage={(file) => { if (file && selectedId) void placePictures([file], { replace: selectedId }); }}
                  onCrop={() => { if (selected) setCropSource({ id: selected.id, src: String(selected.props.src), key: sampleKey }); }} />
              : <PageProperties document={document} tr={tr} band={document.bands.find((band) => band.id === selectedBand)}
                  onDocument={patchDocument} onBand={(patch) => { if (selectedBand) patchBand(selectedBand, patch); }} />)}
            {!document && <p className="ui-hint rs-panel-empty">{tr("emptyDoc")}</p>}
          </div>
          {document && <PaletteDock word={tr} palettes={[
            ...colorPalettes({
              word: tr, targets: colorTargets(selectedElements), target: colorTarget, onTarget: setColorTarget, onColor: applyColor,
              swatches: reportSwatches(document), swatchHint: tr("swatchCopied"),
              onAddSwatch: (color) => patchDocument({ styleTokens: withSwatch(document, color) }),
            }),
            { id: "styles", label: tr("paletteStyles"), content: <StylePalette tr={tr} disabled={!selectedElements.length} names={savedStyles(document).map((style) => style.name)}
              onPreset={applyPreset} onSave={saveStyle}
              onUse={(index) => patchSelectionProps(stylePatch(savedStyles(document)[index]!.props))}
              onRemove={(index) => patchDocument({ styleTokens: withStyles(document, savedStyles(document).filter((_, at) => at !== index)) })} /> },
          ]} />}
        </aside>}
      </div>

      <footer className="rs-status">
        {!!state.formats?.length && <button className="rs-ghost" onClick={() => setShowFormats(true)}>{tr("formats")}</button>}
        {message && <span className="ok">{message}</span>}
        {fixedCount > 0 && <span className="rs-locked-count" role="status"><Icon name="lock" size={12} /> {tr("lockedStay").replace("{count}", String(fixedCount))}</span>}
        {!creating && errors.map((entry) => (
          <span className="bad" key={entry}>
            {tr("errors")}: {entry}
          </span>
        ))}
        {warnings.map((entry) => (
          <span className="warn" key={entry}>
            {tr("warnings")}: {entry}
          </span>
        ))}
        {overflowCount > 0 && (
          <span className="warn">
            {tr("overflowWarning")}: {overflowCount}
          </span>
        )}
        {!state.root && !message && errors.length === 0 && warnings.length === 0 && (
          <span className="rs-hint">{tr("selectFolderFirst")}</span>
        )}
      </footer>
      {menuAt && <ContextMenu label={tr("objectMenu")} menu={{ ...menuAt, entries: objectMenu(menuAt.ids) }} onClose={() => setMenuAt(null)} />}
      {dropTarget?.refused && <div className="ui-drop-note" role="status" style={{ left: dropTarget.x + 14, top: dropTarget.y + 14 }}>{tr("dropRefused")}</div>}
      {pendingImport?.key === sampleKey && (
        <TabularImport sheets={pendingImport.sheets} dataset={pendingImport.dataset} tr={tr}
          schema={document?.datasets.find(dataset => dataset.id === pendingImport.dataset)}
          fields={(() => {
            const fields = asRecord(document?.datasets.find(dataset => dataset.id === pendingImport.dataset)?.schema).fields;
            return Array.isArray(fields) ? fields.filter((field): field is string => typeof field === "string") : [];
          })()}
          onCancel={() => setPendingImport(null)}
          onApply={rows => {
            const existing = parseSampleData();
            if (!existing.valid) return;
            updateSample(JSON.stringify({ ...existing.data, [pendingImport.dataset]: rows }, null, 2));
            setMessage(tr("dataImported").replace("{dataset}", pendingImport.dataset));
            setPendingImport(null);
          }} />
      )}
      {document && linkArgumentEdit && (
        <ReportDialog label={tr("linkedArguments")} onCancel={() => setLinkArgumentEdit(null)}>
          <h3>{tr("linkedArguments")}</h3>
          <p>{linkArgumentEdit.link}</p>
          <p className="rs-hint">{tr("linkedArgumentsHint")}</p>
          <label className="rs-field">
            <span>{tr("linkedArgumentsJson")}</span>
            <textarea rows={5} maxLength={16_000} value={linkArgumentEdit.text} onChange={event => {
              setLinkArgumentEdit({ ...linkArgumentEdit, text: event.target.value, invalid: false });
            }} />
          </label>
          {linkArgumentEdit.invalid && <p role="alert">{tr("linkedArgumentsInvalid")}</p>}
          <div className="rs-modal-actions">
            <button type="button" className="rs-ghost" onClick={() => setLinkArgumentEdit(null)}>{tr("cancel")}</button>
            <button type="button" className="rs-primary" onClick={() => {
              try {
                const value = parseUniqueJson(linkArgumentEdit.text);
                if (!validLinkedReportArguments(value)) throw new Error();
                const next = { ...document.linkedReportArguments };
                if (Object.keys(value).length) next[linkArgumentEdit.link] = value;
                else delete next[linkArgumentEdit.link];
                commit({ ...document, linkedReportArguments: Object.keys(next).length ? next : undefined });
                setLinkArgumentEdit(null);
              } catch { setLinkArgumentEdit({ ...linkArgumentEdit, invalid: true }); }
            }}>{tr("applyLinkedArguments")}</button>
          </div>
        </ReportDialog>
      )}

      <input ref={pictureInput} type="file" accept=".png,.jpg,.jpeg,.webp" hidden
        onChange={(event) => { void placePictures([...event.target.files ?? []], picturePlace.current); event.target.value = ""; }} />
      {cropSource && <ImageCrop source={cropSource.src} tr={tr} onCancel={() => setCropSource(null)}
        onApply={src => {
          const current = imageDocumentRef.current;
          const target = current?.bands.flatMap(band => band.elements).find(element => element.id === cropSource.id);
          if (current && currentSampleKey.current === cropSource.key && target?.type === "image" &&
              target.props.src === cropSource.src && !target.props.contentLocked) {
            commit({ ...current, bands: current.bands.map(band => ({ ...band, elements: band.elements.map(element =>
              element.id === target.id ? { ...element, props: { ...element.props, src } } : element) })) });
          }
          setCropSource(null);
        }} />}

      {showFormats && (
        <ReportDialog className="rs-formats" label={tr("formats")} onCancel={() => setShowFormats(false)}>
            <h3>{tr("formats")}</h3>
            <table>
              <thead>
                <tr>
                  <th>{tr("format")}</th>
                  <th>{tr("create")}</th>
                  <th>{tr("open")}</th>
                  <th>{tr("edit")}</th>
                  <th>{tr("export")}</th>
                </tr>
              </thead>
              <tbody>
                {(state.formats ?? []).map((format) => (
                  <tr key={format.id}>
                    <td>
                      {format.label}
                      <small>{format.extensions.join(" ")}</small>
                    </td>
                    {(["create", "open", "edit", "export"] as const).map((operation) => (
                      <td key={operation}>
                        {tr(
                          (
                            {
                              editable: "capEditable",
                              experimental: "capExperimental",
                              readonly: "capReadonly",
                              "export-only": "capExport",
                              unsupported: "capUnsupported",
                              unknown: "capUnknown",
                            } as const
                          )[format.operations[operation] as string] ?? "capUnknown",
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="rs-modal-actions">
              <button className="rs-primary" onClick={() => setShowFormats(false)}>
                {tr("close")}
              </button>
            </div>
        </ReportDialog>
      )}
      {confirmAction && (
        <ReportDialog label={tr("unsaved")} onCancel={() => { if (!busy) setConfirmAction(null); }}>
            <h3>{tr("unsaved")}</h3>
            <p>{tr("unsavedHint")}</p>
            <div className="rs-modal-actions">
              <button className="rs-ghost" autoFocus disabled={busy} onClick={() => setConfirmAction(null)}>
                {tr("cancel")}
              </button>
              <button
                className="rs-ghost"
                disabled={busy}
                onClick={() => {
                  const run = confirmAction.run;
                  setConfirmAction(null);
                  if (savedJson) setDocument(JSON.parse(savedJson) as ReportDocumentV1);
                  setCodeEdited(false);
                  setCodeText("");
                  setCodeErrors([]);
                  setPast([]);
                  setFuture([]);
                  run();
                }}
              >
                {tr("discard")}
              </button>
              <button
                className="rs-primary"
                disabled={busy}
                onClick={() => {
                  const run = confirmAction.run;
                  void save().then((ok) => {
                    if (!ok) return;
                    setConfirmAction(null);
                    run();
                  });
                }}
              >
                {tr("saveAndContinue")}
              </button>
            </div>
        </ReportDialog>
      )}
    </div>
  );
}

function PaletteIcon({ name }: { name: string }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.3,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "text") {
    return (
      <svg {...common}>
        <path d="M3 3h10M8 3v10M6 13h4" />
      </svg>
    );
  }
  if (name === "field") {
    return (
      <svg {...common}>
        <rect x="2.5" y="3.5" width="11" height="9" rx="1.5" />
        <path d="M5 10V6.5h1.8M5 8.5h1.8" />
      </svg>
    );
  }
  if (name === "image") {
    return (
      <svg {...common}>
        <rect x="2.5" y="3.5" width="11" height="9" rx="1.5" />
        <path d="M4 11l3-3 2 2 1.5-1.5L13 11" />
        <circle cx="6" cy="6" r="1" />
      </svg>
    );
  }
  if (name === "form") {
    return (
      <svg {...common}>
        <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
        <path d="M5 6h6M5 9h6" />
      </svg>
    );
  }
  if (name === "box") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="10" height="10" rx="1.5" />
      </svg>
    );
  }
  if (name === "pageNumber") {
    return (
      <svg {...common}>
        <path d="M4 2.5h8v11H4Z" />
        <path d="M7.2 9.5l1-.5v3" />
      </svg>
    );
  }
  if (name === "signature") {
    return (
      <svg {...common}>
        <path d="M2.5 13h11M3 9.5c2-5 4-6 4-4s-3 5-1.5 5S8 7.5 9 7.5s0 2 1 2 1.5-1 3-1" />
      </svg>
    );
  }
  if (name === "chart") {
    return (
      <svg {...common}>
        <path d="M2.5 13.5h11M4.5 13.5V9M8 13.5V4M11.5 13.5V7" />
      </svg>
    );
  }
  if (name === "line") {
    return (
      <svg {...common}>
        <path d="M2.5 8h11" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="2.5" y="3.5" width="11" height="9" rx="1.5" />
      <path d="M2.5 6.5h11M6.2 6.5v6M9.8 6.5v6" />
    </svg>
  );
}

function PictureView({ element, data }: { element: ReportElement; data?: Record<string, unknown> }) {
  const src = useMemo(() => reportImage(element, data), [element, data]);
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(src)) return <span className="rs-image-stub">{imagePath(element) || String(element.props.alt || "LOGO")}</span>;
  return <img className="rs-image" src={src} alt={String(element.props.alt ?? "")}
    style={{ objectFit: element.props.fit === "cover" ? "cover" : "contain", objectPosition: `${imagePosition(element.props.positionX)}% ${imagePosition(element.props.positionY)}%` }} />;
}

function BandView({
  band,
  locale,
  scale,
  selectedIds,
  movable,
  frame,
  outline,
  guides,
  drop,
  unit,
  editingId,
  onSelect,
  onMenu,
  onOpen,
  onCommitText,
  onBeginDrag,
  onResizeStart,
  onDropElement,
  data,
  barcodeMissing,
}: {
  band: ReportBand;
  locale: string;
  scale: number;
  selectedIds: string[];
  movable: string[];
  frame: Box | null;
  outline: { id: string; tr: (key: ReportKey) => string; onChange: (points: Point[]) => void } | null;
  guides: Guide[];
  drop?: "true" | "refused";
  unit: string;
  editingId: string | null;
  onSelect: (id: string, additive: boolean) => void;
  onMenu: (id: string, event: React.MouseEvent) => void;
  /** A double-click: into a group first, then into the text. */
  onOpen: (id: string) => void;
  onCommitText: (id: string, value: string) => void;
  onBeginDrag: (element: ReportElement, event: React.PointerEvent) => void;
  onResizeStart: (handle: Handle, event: React.PointerEvent) => void;
  onDropElement: (
    type: PaletteType,
    x: number,
    y: number,
    bandId: string,
  ) => void;
  data?: Record<string, unknown>;
  barcodeMissing: string;
}) {
  return (
    <div
      className={`rs-band rs-band-${band.kind}`}
      data-band-id={band.id}
      data-drop={drop}
      style={{ height: band.height * scale }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("text/rs-element")) event.preventDefault();
      }}
      onDrop={(event) => {
        const type = event.dataTransfer.getData("text/rs-element");
        if (!PALETTE_TYPES.includes(type as PaletteType)) return;
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        onDropElement(
          type as PaletteType,
          Math.max(0, Math.round((event.clientX - rect.left) / scale)),
          Math.max(0, Math.round((event.clientY - rect.top) / scale)),
          band.id,
        );
      }}
    >
      {drawOrder(band.elements).map((element) => ({ element, lines: wrappedText(element, band.elements) })).map(({ element, lines }) => (
        <div
          key={element.id}
          data-id={element.id}
          className={`rs-el rs-el-${element.type} ${element.props.outputHidden === true ? "rs-output-hidden" : ""} ${selectedIds.includes(element.id) ? "on" : ""} ${movable.includes(element.id) && !editingId ? "movable" : ""} ${element.props.layoutLocked === true ? "locked" : ""}`}
          style={{
            left: element.box.x * scale,
            top: element.box.y * scale,
            width: element.box.width * scale,
            height: element.box.height * scale,
            boxSizing: "border-box",
            color: typeof element.props.color === "string" ? element.props.color : undefined,
            background: element.type === "line" ? lineBackground(lineStroke(element), (mm) => `${mm * scale}px`)
              : typeof element.props.background === "string" ? element.props.background : undefined,
            fontSize: Number(element.props.fontSize ?? 9) * PT_TO_PX * (scale / MM_TO_PX),
            fontFamily: typeof element.props.font === "string" ? element.props.font : lines ? "Helvetica, Arial, sans-serif" : undefined,
            fontWeight: typeof element.props.fontWeight === "number" ? element.props.fontWeight : undefined,
            fontStyle: element.props.italic === true ? "italic" : undefined,
            lineHeight: typeof element.props.lineHeight === "number" ? element.props.lineHeight : undefined,
            textAlign:
              element.props.align === "center" ||
              element.props.align === "right" ||
              element.props.align === "justify"
                ? element.props.align
                : "left",
            textDecoration:
              [
                element.props.underline === true ? "underline" : "",
                element.props.strike === true ? "line-through" : "",
              ]
                .filter(Boolean)
                .join(" ") || undefined,
            letterSpacing:
              typeof element.props.letterSpacing === "number"
                ? `${element.props.letterSpacing * PT_TO_PX * (scale / MM_TO_PX)}px`
                : undefined,
            border: element.type === "line" ? "none"
              : Number(element.props.borderWidth ?? 0) > 0
                ? `${Number(element.props.borderWidth) * scale}px solid ${
                    typeof element.props.borderColor === "string"
                      ? element.props.borderColor
                      : "#CBD5E1"
                  }`
                : undefined,
            transform:
              typeof element.props.rotation === "number" && element.props.rotation !== 0
                ? `rotate(${element.props.rotation}deg)`
                : undefined,
            whiteSpace: element.props.wrap === false ? "pre" : "pre-wrap",
          }}
          // The browser would start its own drag from selected text or an image and cancel this one.
          onDragStart={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            event.stopPropagation();
            if (!event.isPrimary || event.button !== 0) return;
            onSelect(element.id, event.shiftKey || event.metaKey || event.ctrlKey);
            if ((element.type === "text" || element.groupId) && event.detail === 2) return;
            onBeginDrag(element, event);
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
            onOpen(element.id);
          }}
          onContextMenu={(event) => { event.stopPropagation(); onMenu(element.id, event); }}
        >
          {editingId === element.id && element.type === "text" ? (
            <textarea
              className="rs-inline-edit"
              defaultValue={String(element.props.text ?? "")}
              autoFocus
              onFocus={(event) => event.target.select()}
              onBlur={(event) => onCommitText(element.id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
                  event.preventDefault();
                  (event.target as HTMLTextAreaElement).blur();
                }
              }}
            />
          ) : (
            <>
          {lines?.lines.map((line, index) => {
            // Lines are placed inside the border. Without one, the canvas keeps a transparent border of 1px.
            const border = (Number(element.props.borderWidth) || 0) > 0 ? Number(element.props.borderWidth) * scale : 1, { align } = element.props;
            return <span key={index} className="rs-line" style={{ left: line.left * scale - border, top: line.top * scale - border, width: line.width * scale,
              lineHeight: `${lines.lineHeight * scale}px`, textAlign: align === "right" || align === "center" ? align : "left" }}>{line.text}</span>;
          })}
          {element.type === "text" && !lines &&
            (element.props.list === "bullet" || element.props.list === "number"
              ? String(element.props.text ?? "")
                  .split("\n")
                  .map((line, index) =>
                    `${element.props.list === "bullet" ? "•" : `${index + 1}.`} ${line}`,
                  )
                  .join("\n")
              : String(element.props.text ?? ""))}
          {element.type === "field" && (() => {
            const { text, printed } = fieldSample(element, locale, data);
            return <>
              <em>{String(element.props.label ?? "")}</em>
              <span className={printed ? "rs-printed" : undefined}>{text}</span>
            </>;
          })()}
          {element.type === "table" && (() => {
            const columns = Array.isArray(element.props.columns)
              ? (element.props.columns as Array<Record<string, unknown>>)
              : [];
            const path = typeof element.bindings?.path === "string" ? element.bindings.path : "";
            const dataset = path.split(".")[0] ?? "";
            const rows = Array.isArray((data ?? {})[dataset])
              ? ((data ?? {})[dataset] as Array<Record<string, unknown>>)
              : !path && Array.isArray(element.props.staticRows) ? element.props.staticRows as Array<Record<string, unknown>> : [];
            return (
              <div className="rs-table-stub">
                {(() => {
                  const matrix = tableHeaderMatrix(element.props.headerRows, columns.length);
                  return matrix ? <div className="rs-table-matrix" style={{ display: "grid", gridTemplateColumns: columns.map((column) => `${Number(column.width) > 0 ? Number(column.width) : 1}fr`).join(" "), color: tableHeaderTextColor(element.props.tableHeaderColor), background: String(element.props.tableHeaderColor ?? "#f1f5f9") }}>{matrix.map((cell, index) => <span key={index} style={{ gridColumn: `${cell.column + 1} / span ${cell.colSpan}`, gridRow: `${cell.row + 1} / span ${cell.rowSpan}`, textAlign: cell.align as "left" | "right" | "center", border: `${Math.max(0, Number(element.props.tableBorderWidth ?? 0.2)) * scale}px solid ${String(element.props.tableBorderColor ?? "#bfc9d6")}` }}>{cell.label}</span>)}</div> : <>
                {tableHeaderGroups(columns).some((group) => group.label) && <div className="rs-table-row header" style={{ color: tableHeaderTextColor(element.props.tableHeaderColor), background: String(element.props.tableHeaderColor ?? "#f1f5f9") }}>{tableHeaderGroups(columns).map((group) => <span key={group.start} style={{ flex: columns.slice(group.start, group.start + group.count).reduce((sum, column) => sum + (Number(column.width) > 0 ? Number(column.width) : 1), 0), textAlign: "center" }}>{group.label}</span>)}</div>}
                <div className="rs-table-row header" style={{ color: tableHeaderTextColor(element.props.tableHeaderColor), background: String(element.props.tableHeaderColor ?? "#f1f5f9"), borderColor: String(element.props.tableBorderColor ?? "#bfc9d6") }}>
                  {columns.map((column, index) => (
                    <span key={index} style={{ flex: Number(column.width) > 0 ? Number(column.width) : 1, textAlign: column.align === "right" ? "right" : column.align === "center" ? "center" : "left", border: `${Math.max(0, Number(element.props.tableBorderWidth ?? 0.2)) * scale}px solid ${String(element.props.tableBorderColor ?? "#bfc9d6")}` }}>{String(column.label ?? "")}</span>
                  ))}
                </div>
                </>;
                })()}
                {rows.slice(0, 3).map((row, index) => (
                  <div className="rs-table-row" key={index}>
                    {columns.map((column, columnIndex) => (
                      <span key={columnIndex} style={{ flex: Number(column.width) > 0 ? Number(column.width) : 1, textAlign: column.align === "right" ? "right" : column.align === "center" ? "center" : "left", border: `${Math.max(0, Number(element.props.tableBorderWidth ?? 0.2)) * scale}px solid ${String(element.props.tableBorderColor ?? "#bfc9d6")}` }}>
                        {String(row?.[String(column.key)] ?? "")}
                      </span>
                    ))}
                  </div>
                ))}
                {rows.length === 0 && (
                  <div className="rs-table-row empty">
                    <span>{String(element.props.emptyText ?? "")}</span>
                  </div>
                )}
              </div>
            );
          })()}
          {element.type === "image" && <PictureView element={element} data={data} />}
          {element.type === "chart" && <ChartView element={element} locale={locale} data={data} />}
          {element.type === "barcode" && <Suspense fallback={null}>
            <BarcodePreview element={element} data={data} missing={barcodeMissing} />
          </Suspense>}
          {element.type === "pageNumber" && <span>{pageNumberText({ locale }, element, 1, 1)}</span>}
            </>
          )}
        </div>
      ))}
      {band.elements.filter((element) => element.props.layoutLocked === true && selectedIds.includes(element.id)).map((element) =>
        <span key={`lock-${element.id}`} className="ui-lock-mark" style={{ left: element.box.x * scale, top: element.box.y * scale }}><Icon name="lock" size={12} /></span>)}
      {outline && band.elements.filter((element) => element.id === outline.id && ["tight", "through"].includes(wrapMode(element))).map((element) =>
        <WrapPoints key={element.id} element={element} scale={scale} tr={outline.tr} onChange={outline.onChange} />)}
      {frame && !outline && <SelectionFrame box={frame} scale={scale} prefix="rs" dataName="data-handle" shared={movable.length > 1} onResize={onResizeStart} />}
      <GuideLines guides={guides} scale={scale} unit={unit} />
    </div>
  );
}
