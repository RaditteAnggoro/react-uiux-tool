import {
  Children,
  cloneElement,
  isValidElement,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DragEvent, ReactNode } from "react";
import type {
  AnalysisReport,
  BuildResult,
  JsxElement,
  SourcePatch,
  PatchRequest,
} from "../../src/engine/types";
import { api, setProject, setToken } from "./api";
import NextRuntimeView from "./NextRuntimeView";
import { vscodeSourceUrl } from "./source-location";
import { sourceLineRange } from "./code-location";
import Shortcuts from "./Shortcuts";
import { createIdRemap, RenderedIds, sourceVersion } from "./source-ids";
import ComponentBoards from "./ComponentBoards";
import { flushSync } from "react-dom";
import { isBoardProvider } from "../../src/engine/board-providers";
import { STYLE_KEYS } from "../../src/engine/style-keys";
import CssTokenEditor from "./CssTokenEditor";
import { en, id, evidenceText, type Key } from "./i18n";
import { releaseHistory } from "./release-history";
import { Icon } from "./ui/icons";
import { TextField } from "./ui/fields";
import { cssHex, rememberColor, resolveVariable, type ColorTarget, type Swatch } from "./ui/colors";
import { colorPalettes, PaletteDock, ToolStrip, useColorTarget, useToolEscape, type Tool } from "./ui/palettes";
import { IconButton, PanelResizer, PanelTabs, PropertyRow, Section, usePanels, usePanelWidth, useStoredChoice } from "./ui/panel";
import DesignControls, { sharedStyle } from "./features/react-studio/DesignControls";
import { ContextMenu, isSelectionClick, type MenuEntry } from "./ui/context-menu";
import { canvasAction, isTyping, type CanvasAction } from "./ui/shortcuts";
import { wheelZoom } from "./ui/canvas";
import type { AlignTo, ArrangeAction } from "./ui/arrange";
import type { AlignMode, Box, Handle } from "./canvas/geometry";
import ImagePicker, { type ChosenPicture } from "./features/react-studio/ImagePicker";
import InsertElement from "./features/react-studio/InsertElement";
import { NEW_ELEMENTS, newElement, takesNew, usualClass } from "./features/react-studio/new-elements";
import { EventEditor, PropsEditor } from "./features/react-studio/PropsEditor";
const ReportStudio = lazy(() => import("./features/report-studio/ReportStudio"));
type Screen = "home" | "wizard" | "open" | "analysis" | "studio" | "report";
type ModalName = "language" | "preview" | "about" | "guide" | "review" | "leave-project" | "close-tab" | "history" | "picture" | null;
type InspectorTab = "design" | "props" | "info";
type LeftTab = "layers" | "add" | "files";
/** A change from the side panel. It waits while another change is being written. */
type PanelEdit = { key: string; ids: string[]; operation: PatchRequest["operation"]; extra: Partial<PatchRequest> };
type PageTab = { id: string; path: string; name: string; file: string; selectedId: string | null; selectedIds: string[]; inspectorTab: InspectorTab; zoom: number; kind?: "route" | "design"; componentId?: string };
type CanvasPosition = { elementId: string; instanceIndex: number };
/** `rendered` holds the id for each source version the page may still show. */
type CanvasId = { elementId: string; rendered: Record<string, string> };
type CanvasItem = CanvasId & { instanceIndex: number; component: boolean; roots?: CanvasId[] };
type PlacementRequest = {
  dx?: number; dy?: number;
  align?: AlignMode; distribute?: "x" | "y"; to?: "selection" | "parent" | "page";
  /** Frames in page pixels. Every object keeps its share of the frame. */
  resize?: { from: Box; to: Box; handle: Handle };
};
type InsertPosition = NonNullable<PatchRequest["position"]>;
type ActionKeys = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;
/** Copy and paste of elements stay inside Studio, so they are ordinary keys here and not clipboard events. */
function studioAction(event: ActionKeys): CanvasAction | "copy" | "paste" | null {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
    const key = event.key.toLowerCase();
    if (key === "c") return "copy";
    if (key === "v") return "paste";
  }
  return canvasAction(event);
}
const IDENTITY = /^(?:id|name|fromName|toName|[A-Za-z_$][\w$]*(?:Id|ID))$/;
const MAX_ZOOM = 200;
type Placement = {
  token: number;
  missing: boolean;
  blocked?: boolean;
  items?: { left: number; top: number; width?: number; height?: number; changes: { name: string; value: string }[] }[];
};
type ScrollPosition = { elementId: string | null; instanceIndex: number; left: number; top: number };
/** Real page widths. "panel" uses whatever space the canvas has. */
const VIEWPORT_WIDTHS: Record<string, number | undefined> = { desktop: 1280, tablet: 768, mobile: 390 };
type SourceAnchor = { line: number; hash: string };
type DraftChange = { id: string; file: string; object: string; action: string; anchor: SourceAnchor };
type DraftSummary = {
  count: number;
  canRedo: boolean;
  files: string[];
  history?: { applied: DraftChange[]; undone: DraftChange[] };
};
type ProjectTreeEntry = {
  name: string;
  path: string;
  kind: "directory" | "file";
  browsable: boolean;
};
type ProjectTreeResult = {
  entries: ProjectTreeEntry[];
  truncated: boolean;
};
type Preview = {
  url: string;
  kind?: string;
  warnings?: string[];
  stylesIncomplete?: boolean;
};
/** Conditional JSX is one place in the source, so a usage there can be selected and edited like any other. */
const isEditablePlace = (element: JsxElement) => !element.dynamic || element.conditional === true;
const isEditable = (element: JsxElement) => !["READ_ONLY", "UNRESOLVED", "ERROR"].includes(element.editability);
function elementIcon(tag: string) {
  if (/^h[1-6]$/.test(tag)) return "heading";
  if (/^(p|span|strong|em|label|small|a|li|b|i)$/.test(tag)) return "text";
  if (tag === "button") return "button-control";
  if (/^(input|textarea|select)$/.test(tag)) return "text-input";
  if (/^(img|svg|picture|video)$/.test(tag)) return "assets";
  if (/^(table|thead|tbody|tr|td|th)$/.test(tag)) return "table";
  if (tag === "form") return "form";
  return "box";
}
function componentPaletteIcon(name: string) {
  const value = name.toLowerCase();
  if (/date|month|year|calendar/.test(value)) return "calendar";
  if (/table|grid|list/.test(value)) return "table";
  if (/combo|select|picker|dropdown/.test(value)) return "combo";
  if (/form/.test(value)) return "form";
  if (/button|action/.test(value)) return "button-control";
  if (/alert|notice|message|warning/.test(value)) return "alert";
  if (/file|document|upload/.test(value)) return "file";
  if (/image|avatar|photo/.test(value)) return "assets";
  if (/paragraph|description/.test(value)) return "paragraph";
  if (/heading|title|header/.test(value)) return "heading";
  if (/input|field|text|number|currency|password|search/.test(value))
    return "text-input";
  if (/section|panel|container|layout/.test(value)) return "container";
  return "layers";
}
const BUSINESS_VIEW_DIRECTORIES = new Set([
  "view",
  "views",
  "page",
  "pages",
  "screen",
  "screens",
  "route",
  "routes",
]);
const REUSABLE_COMPONENT_DIRECTORIES = new Set([
  "component",
  "components",
  "ui",
  "shared",
  "common",
  "control",
  "controls",
  "widget",
  "widgets",
  "primitive",
  "primitives",
  "design-system",
  "design_system",
]);
const NON_VISUAL_DIRECTORIES = new Set([
  "context",
  "contexts",
  "provider",
  "providers",
  "hook",
  "hooks",
  "service",
  "services",
  "store",
  "stores",
  "util",
  "utils",
  "lib",
]);
function reusableComponentRank(
  component: AnalysisReport["components"][number],
  routeFiles: Set<string>,
) {
  const file = component.source.file.replaceAll("\\", "/");
  const directories = file.toLowerCase().split("/").slice(0, -1);
  if (
    routeFiles.has(file) ||
    directories.some((directory) => BUSINESS_VIEW_DIRECTORIES.has(directory)) ||
    directories.some((directory) => NON_VISUAL_DIRECTORIES.has(directory)) ||
    /(?:Provider|Context|Router)$/.test(component.name)
  )
    return null;
  if (
    directories.some((directory) =>
      REUSABLE_COMPONENT_DIRECTORIES.has(directory),
    )
  )
    return 0;
  const fileName = file.split("/").at(-1)?.replace(/\.[^.]+$/, "").toLowerCase();
  if (["app", "main", "index", "root", "router"].includes(fileName || ""))
    return null;
  return component.references.length ? 1 : null;
}
function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  const fieldId = useId();
  const labelControl = (node: ReactNode): ReactNode => {
    if (!isValidElement<Record<string, any>>(node)) return node;
    if (
      typeof node.type === "string" &&
      ["input", "textarea", "select"].includes(node.type)
    )
      return cloneElement(node, {
        id: node.props.id || fieldId,
        "aria-label": node.props["aria-label"] || label,
        ...(hint ? { "aria-describedby": fieldId + "-hint" } : {}),
      });
    return node.props.children
      ? cloneElement(node, {}, Children.map(node.props.children, labelControl))
      : node;
  };
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      {Children.map(children, labelControl)}
      {hint && <small id={fieldId + "-hint"}>{hint}</small>}
    </div>
  );
}
function Modal({
  title,
  onClose,
  children,
  wide = false,
  closeLabel = "Close",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  closeLabel?: string;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeDialog = useRef(onClose);
  closeDialog.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const focusables = () =>
      Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          "button,input,select,textarea,a[href]",
        ) || [],
      ).filter((e) => !e.hasAttribute("disabled"));
    focusables()[0]?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDialog.current();
      if (e.key === "Tab") {
        const items = focusables();
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-heading">
          <h2>{title}</h2>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label={closeLabel}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export default function App() {
  const [language, setLanguage] = useState<"en" | "id">(() =>
    localStorage.getItem("uiux-language") === "id" ? "id" : "en",
  );
  const [theme, setTheme] = useState(
    () => localStorage.getItem("uiux-theme") || "light",
  );
  const t = (key: Key) => (language === "id" ? id : en)[key];
  const evidence = (value: string) => evidenceText(value, language);
  const [reportReturn, setReportReturn] = useState<"home" | "studio">("home");
  const reportLauncher = useRef<HTMLButtonElement>(null);
  const [session, setSession] = useState<any>(null),
    [screen, setScreen] = useState<Screen>("home"),
    [openModal, setModal] = useState<ModalName>(null);
  /** Where the picture goes that is being chosen. Without a position it replaces the one of this element. */
  const [picturePlace, setPicturePlace] = useState<{ element: JsxElement; position: InsertPosition | null } | null>(null);
  // The keys of the canvas wait for the list of pictures as they do for any other dialog.
  const modal: ModalName = picturePlace ? "picture" : openModal;
  const [report, setReport] = useState<AnalysisReport | null>(null),
    [preview, setPreview] = useState<Preview | null>(null),
    [previewState, setPreviewState] = useState<
      "stopped" | "starting" | "ready" | "error"
    >("stopped"),
    [patch, setPatch] = useState<SourcePatch | null>(null),
    [designTarget, setDesignTarget] = useState<string | null>(null);
  const [draftCount, setDraftCount] = useState(0);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftRedo, setDraftRedo] = useState(false);
  const [draftPreviewStale, setDraftPreviewStale] = useState(false);
  const [draftRecovered, setDraftRecovered] = useState(false);
  const [buildStatus, setBuildStatus] = useState<{ state: "running" | "success" | "error"; message: string; output?: string } | null>(null);
  const [changeEntries, setChangeEntries] = useState<DraftChange[]>([]);
  const [undoneChanges, setUndoneChanges] = useState<DraftChange[]>([]);
  const canvasMore = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const menu = canvasMore.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const [selectionCandidates, setSelectionCandidates] = useState<JsxElement[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [selectionWarning, setSelectionWarning] = useState(""),
    [toast, setToast] = useState(""),
    [pendingInsert, setPendingInsert] = useState(""),
    [draggingPalette, setDraggingPalette] = useState(false);
  const activeActions = useRef(0);
  const [path, setPath] = useState(""),
    [wizardStep, setWizardStep] = useState(0),
    [plan, setPlan] = useState<any>(null);
  const [form, setForm] = useState({
    parentDirectory: "",
    name: "my-react-app",
    framework: "vite",
    template: "dashboard",
    styling: "css",
  });
  const [selectedId, setSelectedId] = useState<string | null>(null),
    [selectedIds, setSelectedIds] = useState<string[]>([]),
    [layerSearch, setLayerSearch] = useState(""),
    [pageSearch, setPageSearch] = useState(""),
    [componentSearch, setComponentSearch] = useState("");
  const [leftTab, setLeftTab] = useStoredChoice<LeftTab>("uiux-tab-react", ["layers", "add", "files"], "layers");
  const panels = usePanels();
  const [leftWidth, resizeLeft] = usePanelWidth("left", 260);
  const [rightWidth, resizeRight] = usePanelWidth("right", 300);
  /** The source file whose elements the Layers tab lists. */
  const [layerFile, setLayerFile] = useState("");
  const layerList = useRef<HTMLDivElement>(null);
  const [treeChildren, setTreeChildren] = useState<
      Record<string, ProjectTreeEntry[]>
    >({}),
    [treeTruncated, setTreeTruncated] = useState<Set<string>>(new Set()),
    [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set()),
    [treeLoading, setTreeLoading] = useState<Set<string>>(new Set()),
    [guideStep, setGuideStep] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("design"),
    [bottomTab, setBottomTab] = useState<Key>("changes"),
    [bottomOpen, setBottomOpen] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [mode, setMode] = useState<"design" | "code">("design"),
    [viewport, setViewport] = useState("desktop"),
    // 0 fits the page in the canvas.
    [zoom, setZoom] = useState(0),
    [route, setRoute] = useState("/");
  const [pageTabs, setPageTabs] = useState<PageTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [draftFiles, setDraftFiles] = useState<string[]>([]);
  const [closeTabId, setCloseTabId] = useState<string | null>(null);
  const [tabSwitching, setTabSwitching] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const tabNavigation = useRef<{ target: PageTab | null; after?: () => void; startingPreview?: Preview } | null>(null);
  const navigatingTab = useRef(false);
  const [source, setSource] = useState("");
  const [codeFile, setCodeFile] = useState("");
  const [codeSearchOpen, setCodeSearchOpen] = useState(false);
  const [codeSearch, setCodeSearch] = useState("");
  const [codeMatch, setCodeMatch] = useState(0);
  const [codeRevealLine, setCodeRevealLine] = useState<number | null>(null);
  const [codeAnchorStale, setCodeAnchorStale] = useState(false);
  const editorSource = report && codeFile ? vscodeSourceUrl(report.projectRoot, codeFile, codeRevealLine) : undefined;
  const codeSearchInput = useRef<HTMLInputElement>(null);
  const draftPreviewTimer = useRef<number | null>(null);
  const renderedIds = useRef(new RenderedIds());
  // The open page already shows a placed object, so it must reload instead of hot-updating.
  const localPlacement = useRef(false);
  const pendingMove = useRef<{ ids: string[]; request: PlacementRequest } | null>(null);
  /** A drag or resize is running in the canvas, so Escape belongs to it. */
  const canvasGesture = useRef(false);
  /** The element whose text is being edited on the canvas. */
  const editedText = useRef<string | null>(null);
  const [canvasMenu, setCanvasMenu] = useState<{ x: number; y: number } | null>(null);
  const [alignTo, setAlignTo] = useState<AlignTo>("selection");
  /** Whether a flex, grid or absolute layout on the page places the selected objects. */
  const [canvasPlace, setCanvasPlace] = useState<{ key: string; place: "" | "container" | "positioned" }>({ key: "", place: "" });
  const [tool, setTool] = useState<Tool>("select");
  useToolEscape(tool, setTool);
  const placementToken = useRef(0);
  const placementReply = useRef<{ token: number; resolve: (value: Placement | null) => void } | null>(null);
  const placementCheck = useRef<{ id: string; left: number; top: number; width?: number; height?: number }[] | null>(null);
  const scrollPositions = useRef(new Map<string, Map<string, ScrollPosition>>());
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const measureCanvas = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCanvasSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const pageWidth = VIEWPORT_WIDTHS[viewport] ?? canvasSize.width;
  const canvasScale = zoom ? zoom / 100 : canvasSize.width && pageWidth ? Math.min(1, canvasSize.width / pageWidth) : 1;
  const zoomPercent = Math.round(canvasScale * 100);
  const pageHeight = canvasSize.height / canvasScale;
  const lastBoardProps = useRef(new Map<string, Record<string, unknown>>());
  const [boardProviderIds, setBoardProviderIds] = useState<Record<string, readonly string[]>>({});
  const [changingProvider, setChangingProvider] = useState(false);
  const changingProviderRef = useRef(false);
  const boardKey = designTarget && report ? JSON.stringify([report.projectRoot, designTarget]) : null;
  const sendBoardProps = (props: Record<string, unknown>) => {
    if (!preview || !designTarget) return;
    frame.current?.contentWindow?.postMessage({ type: "uiux:board-args", component: designTarget, props }, new URL(preview.url).origin);
  };
  const codeSource = useRef<HTMLPreElement>(null);
  const codeViewport = useRef<HTMLDivElement>(null);
  const codeRequest = useRef(0);
  const activeCodeLine = codeRevealLine ? sourceLineRange(source, codeRevealLine) : null;
  const codeMatches = useMemo(() => {
    if (!codeSearch) return [];
    const text = source.toLocaleLowerCase(), query = codeSearch.toLocaleLowerCase();
    const matches: number[] = [];
    for (let index = text.indexOf(query); index !== -1 && matches.length < 2000; index = text.indexOf(query, index + query.length)) matches.push(index);
    return matches;
  }, [source, codeSearch]);
  useEffect(() => { setCodeMatch(0); }, [codeSearch, source]);
  useEffect(() => {
    if (codeSearchOpen) codeSearchInput.current?.focus();
  }, [codeSearchOpen]);
  useEffect(() => {
    if (codeSearchOpen) codeSource.current?.querySelector('[data-current-match="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [codeMatch, codeMatches, codeSearchOpen]);
  useEffect(() => {
    const onFind = (event: KeyboardEvent) => {
      if (screen === "studio" && mode === "code" && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault(); setCodeSearchOpen(true); requestAnimationFrame(() => codeSearchInput.current?.focus());
      }
    };
    window.addEventListener("keydown", onFind);
    return () => window.removeEventListener("keydown", onFind);
  }, [screen, mode]);
  const [copiedIds, setCopiedIds] = useState<string[]>([]);
  useEffect(() => { setCopiedIds([]); }, [report?.projectRoot]);
  useEffect(() => { if (screen !== "studio") setSelectionWarning(""); }, [screen]);
  const [propRequest, setPropRequest] = useState<string | null>(null);
  const panelEdits = useRef<PanelEdit[]>([]);
  /** Panel values already sent, shown until the source report contains them. */
  const [pendingValues, setPendingValues] = useState<Record<string, unknown>>({});
  const pendingSave = useRef(false);
  const serverLogs = useRef<string[] | null>(null);
  const canvasPressed = useRef(false);
  const [styleName, setStyleName] = useState(""), [styleValue, setStyleValue] = useState("");
  const [duplicateIdentity, setDuplicateIdentity] = useState(""),
    [duplicateValue, setDuplicateValue] = useState("");
  const [logs, setLogs] = useState<string[]>([]),
    [sourceChanged, setSourceChanged] = useState(false),
    [watchingIncomplete, setWatchingIncomplete] = useState(false),
    [projectSwitched, setProjectSwitched] = useState(false),
    [checkpoint, setCheckpoint] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const previewSelections = useRef(
    new Map<string, CanvasPosition>(),
  );
  const pendingUndo = useRef(false);
  const readySelectionToken = useRef(0);
  const allElements = report?.elements || [];
  const elementById = useMemo(
    () => new Map(allElements.map((element) => [element.id, element])),
    [report?.elements],
  );
  const selected = selectedId ? elementById.get(selectedId) || null : null;
  const selectedElements = selectedIds
    .map((id) => elementById.get(id))
    .filter((element): element is JsxElement => !!element);
  const selectedDefinition = selected?.componentId
    ? report?.components.find(
        (component) => component.id === selected.componentId,
      )
    : undefined;
  const ownerDefinition = selected?.ownerComponent
    ? report?.components.find(
        (component) => component.id === selected.ownerComponent,
      )
    : undefined;
  const componentsByFile = useMemo(() => {
    const result = new Map<string, AnalysisReport["components"]>();
    for (const component of report?.components || []) {
      const group = result.get(component.source.file) || [];
      group.push(component);
      result.set(component.source.file, group);
    }
    return result;
  }, [report?.components]);
  const elementsByOwner = useMemo(() => {
    const result = new Map<string, JsxElement[]>();
    for (const element of allElements) {
      if (!element.ownerComponent) continue;
      const group = result.get(element.ownerComponent) || [];
      group.push(element);
      result.set(element.ownerComponent, group);
    }
    return result;
  }, [report?.elements]);
  /** Ids and names inside an element that a copy may not share with it. */
  const identitiesOf = (root: JsxElement) => {
    const found: { key: string; elementId: string; tag: string; name: string; value: string | number }[] = [];
    const visit = (element: JsxElement) => {
      for (const prop of element.props)
        if (IDENTITY.test(prop.name) && (typeof prop.value === "string" || typeof prop.value === "number"))
          found.push({ key: JSON.stringify([element.id, prop.name]), elementId: element.id, tag: element.tag, name: prop.name, value: prop.value });
      for (const id of element.children) {
        const child = elementById.get(id);
        if (child) visit(child);
      }
    };
    visit(root);
    return found;
  };
  /** The next value for a copied id or name that nothing in the project uses. */
  const freeIdentity = ({ name, value }: { name: string; value: string | number }) => {
    const used = new Set(allElements.flatMap((element) => element.props.filter((prop) => prop.name === name).map((prop) => String(prop.value))));
    if (typeof value === "number") {
      let next = value + 1;
      while (used.has(String(next))) next++;
      return next;
    }
    let next = `${value}Copy`;
    for (let suffix = 2; used.has(next); suffix++) next = `${value}Copy${suffix}`;
    return next;
  };
  /** Colour variables of the project. The value on `:root` counts; themes may override it. */
  const variables = useMemo(() => {
    const values = new Map<string, string>();
    for (const token of report?.styleTokens ?? []) if (!values.has(token.name) || token.selector === ":root") values.set(token.name, token.value);
    return values;
  }, [report?.styleTokens]);
  const resolveColor = (value: string) => resolveVariable(value, variables);
  const swatches = useMemo<Swatch[]>(() => [...variables].flatMap(([name, value]) => {
    const color = resolveVariable(value, variables);
    return color && CSS.supports("color", color) ? [{ name, value: `var(${name})`, color }] : [];
  }).slice(0, 80), [variables]);
  const duplicateCandidates = useMemo(() => selected ? identitiesOf(selected) : [], [selectedId, report?.analyzedAt]);
  const frameUrl = preview?.url ? new URL(route, preview.url) : null;
  if (frameUrl && previewRevision) frameUrl.searchParams.set("__view", String(previewRevision));
  const frameSrc = frameUrl?.href;
  const act = async (fn: () => Promise<void>) => {
    activeActions.current += 1;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      if (preview && previewState === "ready") setPreviewState("ready");
    } finally {
      activeActions.current -= 1;
      if (activeActions.current === 0) setBusy(false);
    }
  };
  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 4000);
  };
  const tabDirty = (tab: PageTab) => draftFiles.includes(tab.file);
  const routeName = (path: string) => path === "/" ? "Home" : path.split("/").filter(Boolean).pop() ?? path;
  const persistActiveTab = () => setPageTabs((tabs) => tabs.map((tab) => tab.id === activeTabId ? { ...tab, selectedId, selectedIds, inspectorTab, zoom } : tab));
  const activateTab = async (target: PageTab | null, after?: () => void, startingPreview?: Preview) => {
    tabNavigation.current = { target, after, startingPreview };
    if (changingProviderRef.current || navigatingTab.current) return;
    persistActiveTab();
    navigatingTab.current = true;
    setTabSwitching(true);
    setError("");
    let renderedTarget = startingPreview ? null : designTarget;
    let targetChanged = false;
    try {
      while (tabNavigation.current) {
        const next = tabNavigation.current;
        tabNavigation.current = null;
        const componentId = next.target?.componentId ?? null;
        const component = componentId ? report?.components.find(item => item.id === componentId) : undefined;
        try {
          if (componentId && !component) throw new Error(t("privateDesignComponent"));
          if ((preview || startingPreview) && componentId !== renderedTarget) {
            await api("preview/design", component
              ? { approved: true, file: component.source.file, componentName: component.name, providerIds: boardProviderIds[JSON.stringify([report?.projectRoot, component.id])] }
              : { approved: true, clear: true });
            renderedTarget = componentId;
            targetChanged = true;
          }
        } catch (err) {
          if (tabNavigation.current) continue;
          if (targetChanged) {
            const previous = report?.components.find(item => item.id === designTarget);
            await api("preview/design", previous
              ? { approved: true, file: previous.source.file, componentName: previous.name, providerIds: boardKey ? boardProviderIds[boardKey] : undefined }
              : { approved: true, clear: true });
          }
          throw err;
        }
        if (tabNavigation.current) continue;
        setActiveTabId(next.target?.id ?? null);
        setRoute(next.target?.path ?? "/");
        setSelectedId(next.target?.selectedId ?? null);
        setSelectedIds(next.target?.selectedIds ?? []);
        previewSelections.current.clear();
        setInspectorTab(next.target?.inspectorTab ?? "design");
        setZoom(next.target?.zoom ?? 0);
        setMode("design");
        setDesignTarget(renderedTarget);
        if (targetChanged) {
          setPreviewState("starting");
          setPreviewRevision(revision => revision + 1);
        }
        next.after?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      navigatingTab.current = false;
      setTabSwitching(false);
    }
  };
  const switchTab = (id: string) => {
    const target = pageTabs.find((tab) => tab.id === id);
    if (!target || (target.id === activeTabId && !navigatingTab.current)) return;
    void activateTab(target);
  };
  const removeTab = (id: string, after?: () => void) => {
    const remaining = pageTabs.filter((tab) => tab.id !== id);
    const remove = () => {
      setPageTabs(tabs => tabs.filter(tab => tab.id !== id));
      after?.();
    };
    if (activeTabId === id) {
      const index = pageTabs.findIndex((tab) => tab.id === id);
      void activateTab(remaining[index] ?? remaining.at(-1) ?? null, remove);
    }
    else remove();
  };
  const closeTab = (id: string) => {
    const tab = pageTabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    if (tabDirty(tab)) {
      setCloseTabId(id);
      setModal("close-tab");
    } else removeTab(id);
  };
  const openTab = (path: string, activate = true) => {
    if (!report) return;
    const existing = pageTabs.find((tab) => tab.kind !== "design" && tab.path === path);
    if (existing) { if (activate) switchTab(existing.id); return; }
    if (pageTabs.length >= 3) {
      const clean = pageTabs.find((tab) => !tabDirty(tab) && tab.id !== activeTabId);
      if (!clean) {
        setError(language === "id" ? "Maksimal 3 tab. Simpan atau tutup satu tab dulu." : "Maximum 3 tabs. Save or close one tab first.");
        return;
      }
      setPageTabs((tabs) => tabs.filter((tab) => tab.id !== clean.id));
      flash(t("tabReplaced").replace("{name}", clean.name));
    }
    const file = report.routes.find((candidate) => candidate.path === path)?.file ?? report.files.find((candidate) => /(^|\/)App\.[jt]sx?$/.test(candidate.file))?.file ?? "";
    const tab: PageTab = { id: `tab:${path}`, path, name: routeName(path), file, selectedId: null, selectedIds: [], inspectorTab: "design", zoom: 0, kind: "route" };
    setPageTabs((tabs) => [...tabs, tab]);
    if (activate) void activateTab(tab);
  };
  const recordChange = (patch: SourcePatch, object: string, action: string) => {
    const original = patch.before.split(/\r?\n/);
    const edited = patch.after.split(/\r?\n/);
    const firstChange = edited.findIndex((line, index) => original[index] !== line);
    const line = firstChange < 0 ? edited.length : firstChange + 1;
    setUndoneChanges([]);
    setChangeEntries((entries) => [
      ...entries,
      { id: patch.id, file: patch.file, object, action, anchor: { line, hash: patch.afterHash } },
    ].slice(-50));
  };
  const multiSelectHint =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
      ? "⌘+click"
      : "Ctrl+click";
  const openGuide = () => {
    setGuideStep(0);
    setModal("guide");
  };
  // An edit can finish after another object was selected, so its result must not use the older selection.
  const latest = useRef({ report, selectedId, selectedIds, previewState });
  latest.current = { report, selectedId, selectedIds, previewState };
  /** The canvas commands, always with the values of the latest drawing. */
  const runAction = useRef<(action: CanvasAction | "copy" | "paste") => void>(() => {});
  /** The keys that act on the selection, also with the latest values. */
  const selectionKeys = useRef({ remove: () => {}, nudge: (_key: string, _step: number) => {}, clear: () => {} });
  const waitingKeys = useRef<Array<{ token: number; run: () => void }>>([]);
  const lastKeyToken = useRef(0);
  const releaseKeys = (token: number) => {
    while (waitingKeys.current[0] && waitingKeys.current[0].token <= token) flushSync(waitingKeys.current.shift()!.run);
  };
  /**
   * The canvas reports a click with a message, and a key pressed right after the click can overtake it.
   * The key therefore waits for an answer from the canvas, which comes after everything it sent before.
   */
  const afterCanvas = useRef<(run: () => void) => void>(() => {});
  const canvasWheel = useRef<{ zoom: (direction: 1 | -1) => void; at: { x: number; y: number } | null; turn: ReturnType<typeof wheelZoom> }>(null!);
  canvasWheel.current ??= { zoom: () => {}, at: null, turn: wheelZoom((direction) => canvasWheel.current.zoom(direction)) };
  const applyReport = (value: AnalysisReport, change?: SourcePatch) => {
    const { report, selectedId, selectedIds } = latest.current;
    setProject(value.projectRoot);
    const remap = createIdRemap(report?.elements ?? [], value.elements, change);
    if (change) renderedIds.current.apply(change, report?.elements ?? [], remap);
    const remapAll = (ids: string[]) => [...new Set(ids.flatMap((id) => remap(id) ?? []))];
    const nextSelectedIds = remapAll(selectedIds);
    const nextSelectedId = remap(selectedId);
    previewSelections.current = new Map([...previewSelections.current].flatMap(([id, position]) => {
      const nextId = remap(id);
      const elementId = remap(position.elementId);
      return nextId && elementId ? [[nextId, { ...position, elementId }] as const] : [];
    }));
    for (const [tab, positions] of scrollPositions.current)
      scrollPositions.current.set(tab, new Map([...positions].flatMap(([key, position]) => {
        if (position.elementId === null) return [[key, position] as const];
        const elementId = remap(position.elementId);
        return elementId ? [[`${elementId}#${position.instanceIndex}`, { ...position, elementId }] as const] : [];
      })));
    if (pendingMove.current) pendingMove.current.ids = remapAll(pendingMove.current.ids);
    for (const edit of panelEdits.current) edit.ids = remapAll(edit.ids);
    editedText.current = remap(editedText.current);
    // Draw at once: a click before the next drawing would still carry the old object ids.
    flushSync(() => {
      setExpandedNodes((keys) => new Set([...keys].flatMap((key) => {
        if (!key.startsWith("element:")) return [key];
        const id = remap(key.slice(8));
        return id ? [`element:${id}`] : [];
      })));
      setPageTabs((tabs) => tabs.map((tab) => ({ ...tab, selectedId: remap(tab.selectedId), selectedIds: remapAll(tab.selectedIds) })));
      setReport(value);
      setSourceChanged(false);
      setCopiedIds(remapAll);
      setSelectedIds(nextSelectedIds);
      setSelectedId(
        nextSelectedId && nextSelectedIds.includes(nextSelectedId)
          ? nextSelectedId
          : nextSelectedIds.at(-1) ?? nextSelectedId,
      );
    });
  };
  const leaveProject = () => {
    if (draftOpen) return setModal("leave-project");
    setScreen("home");
    if (preview) flash(t("leavePreviewHint"));
  };
  const switchLanguage = (value: "en" | "id") => {
    setLanguage(value);
    localStorage.setItem("uiux-language", value);
    document.documentElement.lang = value;
  };
  useEffect(() => {
    if (!draftOpen) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draftOpen]);
  useEffect(() => {
    document.documentElement.lang = language;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () =>
      (document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme);
    update();
    media.addEventListener("change", update);
    localStorage.setItem("uiux-theme", theme);
    return () => media.removeEventListener("change", update);
  }, [theme, language]);
  useEffect(() => {
    void act(async () => {
      const value = await api("session");
      setToken(value.token);
      setSession(value);
      setForm((f) => ({
        ...f,
        parentDirectory: value.cwd || value.home || "",
      }));
      if (!localStorage.getItem("uiux-language")) setModal("language");
      if (new URLSearchParams(window.location.search).has("new"))
        setScreen("wizard");
      if (value.initialPath) {
        setPath(value.initialPath);
        applyReport(await api("open", { path: value.initialPath }));
        setScreen("analysis");
      }
    });
  }, []);
  useEffect(() => {
    if (!report) return;
    const timer = window.setInterval(() => {
      api("status")
        .then((value) => {
          // The server only knows its own messages, so add its new ones to the errors kept here.
          const lines: string[] = value.logs || [], seen = serverLogs.current;
          serverLogs.current = lines;
          let known = Math.min(seen?.length ?? 0, lines.length);
          while (known && !lines.slice(0, known).every((line, index) => line === seen!.at(index - known))) known -= 1;
          setLogs((current) => {
            const added = seen ? lines.slice(known) : lines.filter((line) => !current.includes(line));
            return added.length ? [...current, ...added].slice(-200) : current;
          });
          setSourceChanged(!!value.sourceChanged);
          setWatchingIncomplete(!!value.watchingIncomplete);
          setProjectSwitched(value.projectRoot !== report.projectRoot);
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [report?.projectRoot]);
  useEffect(() => {
    const warn = () => { setSourceChanged(true); setError(t("refreshAfterWriteFailed")); };
    window.addEventListener("uiux:refresh-failed", warn);
    return () => window.removeEventListener("uiux:refresh-failed", warn);
  }, [language]);
  useEffect(() => {
    if (!report) return;
    let active = true;
    setTreeChildren({});
    setTreeTruncated(new Set());
    setExpandedNodes(new Set(["dir:"]));
    setTreeLoading(new Set([""]));
    api<ProjectTreeResult>("tree")
      .then((value) => {
        if (!active) return;
        setTreeChildren({ "": value.entries });
        if (value.truncated) setTreeTruncated(new Set([""]));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setTreeLoading(new Set()));
    return () => {
      active = false;
    };
  }, [report?.projectRoot]);
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (
        !frame.current ||
        event.source !== frame.current.contentWindow ||
        !preview
      )
        return;
      let origin = "";
      try {
        origin = new URL(preview.url).origin;
      } catch {
        return;
      }
      if (event.origin !== origin) return;
      if (event.data?.type === "uiux:loading") {
        canvasGesture.current = false;
        setPreviewState("starting");
        localPlacement.current = false;
        placementReply.current?.resolve(null);
      }
      if (event.data?.type === "uiux:placed") {
        if (event.data.token === placementReply.current?.token) placementReply.current?.resolve(event.data as Placement);
        return;
      }
      if (event.data?.type === "uiux:verified") {
        placementCheck.current = null;
        if (event.data.missed === true) setSelectionWarning(t("componentIgnoresPosition"));
        return;
      }
      if (event.data?.type === "uiux:scroll") {
        const { instanceIndex, left, top } = event.data;
        if (!activeTabId || ![instanceIndex, left, top].every(Number.isFinite)) return;
        const elementId = typeof event.data.elementId === "string" ? renderedIds.current.toCurrent(event.data.elementId, event.data.version) : null;
        if (event.data.elementId !== null && !elementId) return;
        const positions = scrollPositions.current.get(activeTabId) ?? new Map<string, ScrollPosition>();
        positions.set(elementId ? `${elementId}#${instanceIndex}` : "page", { elementId, instanceIndex, left, top });
        scrollPositions.current.set(activeTabId, positions);
        return;
      }
      if (event.data?.type === "uiux:ready") {
        readySelectionToken.current += 1;
        sendCanvasSelection(readySelectionToken.current);
        const board = boardKey && lastBoardProps.current.get(boardKey);
        if (board) sendBoardProps(board);
        else if (event.data.empty === true) setSelectionWarning(t("componentEmpty"));
      }
      if (event.data?.type === "uiux:selection-applied" && event.data.token === readySelectionToken.current && readySelectionToken.current > 0) {
        setPreviewState("ready");
        const items = (placementCheck.current ?? []).flatMap(({ id, ...place }) => {
          const element = report?.elements.find((candidate) => candidate.id === id);
          return element ? [{ ...canvasItem(element), ...place }] : [];
        });
        if (items.length) postToCanvas({ type: "uiux:verify", items });
      }
      if (event.data?.type === "uiux:error") {
        setPreviewState("error");
        setError(
          typeof event.data.message === "string"
            ? event.data.message
            : "Preview runtime error",
        );
      }
      if (event.data?.type === "uiux:undo") {
        requestUndo();
        return;
      }
      if (event.data?.type === "uiux:redo") {
        if (!busy) void redoDraft();
        return;
      }
      if (event.data?.type === "uiux:move-blocked") {
        setSelectionWarning(t("positionLocked"));
        return;
      }
      if (event.data?.type === "uiux:gesture") {
        canvasGesture.current = event.data.active === true;
        return;
      }
      if (event.data?.type === "uiux:key") {
        const { key, code } = event.data;
        const action = typeof key === "string" && typeof code === "string" ? studioAction({
          key, code, ctrlKey: event.data.ctrlKey === true, metaKey: event.data.metaKey === true, shiftKey: event.data.shiftKey === true, altKey: false,
        }) : null;
        if (action) runAction.current(action);
        return;
      }
      if (event.data?.type === "uiux:turn") {
        if (Number.isSafeInteger(event.data.token)) releaseKeys(event.data.token);
        return;
      }
      if (event.data?.type === "uiux:versions") {
        if (Array.isArray(event.data.versions)) renderedIds.current.shown = new Set(event.data.versions.filter((version: unknown) => typeof version === "string").slice(0, 500));
        return;
      }
      if (event.data?.type === "uiux:wheel") {
        const { deltaY, x, y } = event.data;
        if ([deltaY, x, y].every(Number.isFinite)) canvasWheel.current.at = { x, y }, canvasWheel.current.turn({ deltaY });
        return;
      }
      if (event.data?.type === "uiux:place-kind") {
        const { key, place } = event.data;
        if (typeof key === "string" && ["", "container", "positioned"].includes(place)) setCanvasPlace((current) => current.key === key && current.place === place ? current : { key, place });
        return;
      }
      if (event.data?.type === "uiux:tool-select") {
        setTool("select");
        return;
      }
      if (event.data?.type === "uiux:pan-by") {
        if (Number.isFinite(event.data.dx)) frame.current?.closest(".canvas-area")?.scrollBy({ left: -event.data.dx, behavior: "instant" });
        return;
      }
      if (event.data?.type === "uiux:context") {
        const rect = frame.current?.getBoundingClientRect(), { x, y } = event.data;
        if (rect && Number.isFinite(x) && Number.isFinite(y)) setCanvasMenu({ x: rect.left + x * canvasScale, y: rect.top + y * canvasScale });
        return;
      }
      if (event.data?.type === "uiux:text") {
        const id = editedText.current;
        editedText.current = null;
        if (id && typeof event.data.value === "string" && event.data.value.length <= 10_000) {
          const edit: PanelEdit = { key: "text:", ids: [id], operation: "text", extra: { value: event.data.value } };
          if (busy) panelEdits.current.push(edit);
          else runPanelEdit(edit);
        }
        return;
      }
      if (event.data?.type === "uiux:text-closed") {
        // Keys go back to Studio, where the panels are.
        if (document.activeElement === frame.current) frame.current?.blur();
        return;
      }
      if (event.data?.type === "uiux:drop-missed") {
        setSelectionWarning(t("dropNoContainer"));
        return;
      }
      let placing = false;
      const data = typeof event.data?.elementId === "string"
        ? { ...event.data, elementId: renderedIds.current.toCurrent(event.data.elementId, event.data.version) }
        : event.data;
      try {
          if (data?.type === "uiux:marquee") {
            canvasPressed.current = true;
            const items: Array<Record<string, unknown>> = Array.isArray(data.items) ? data.items : [];
            const resolved: Array<{ element: JsxElement; item: Record<string, unknown> }> = [];
            for (const item of items) {
              const id = typeof item.elementId === "string" ? renderedIds.current.toCurrent(item.elementId, item.version) : null;
              const element = report?.elements.find((candidate) => candidate.id === id);
              if (element) resolved.push({ element: singleUsage(element) ?? element, item: { ...item, elementId: id } });
            }
            if (resolved.length === 0) return;
            const additive = data.additive === true;
            const ids = [...new Set(resolved.map((entry) => entry.element.id))];
            const next = additive ? [...new Set([...selectedIds, ...ids])] : ids;
            if (!additive) previewSelections.current.clear();
            resolved.forEach(({ element, item }) => {
              if (!previewSelections.current.has(element.id)) previewSelections.current.set(element.id, {
                elementId: String(item.elementId ?? element.id),
                instanceIndex: Number(item.instanceIndex) || 0,
              });
            });
            setSelectedIds(next);
            setSelectedId(resolved.at(-1)!.element.id);
            setSelectionWarning("");
            return;
          }

      if (
        [
          "uiux:select",
          "uiux:drop",
          "uiux:nudge",
          "uiux:move",
          "uiux:resize",
          "uiux:edit-text",
          "uiux:delete",
        ].includes(data?.type) &&
        typeof data.elementId === "string"
      ) {
        const sourceElement = report?.elements.find(
          (element) => element.id === data.elementId,
        );
        if (sourceElement) {
          if (data.type === "uiux:select") {
            setSelectionCandidates([]);
            // The canvas does not take focus, so a page tab or field would keep receiving the arrow keys.
            const focused = document.activeElement;
            if (focused instanceof HTMLElement && focused !== frame.current) focused.blur();
          }
          let target = sourceElement;
          if (
            sourceElement.ownerComponent &&
            sourceElement.ownerComponent !== designTarget
          ) {
            const usages = componentUsages(sourceElement);
            if (usages.length === 1) target = usages[0];
            else if (designTarget) {
              if (!usages.length && ["div", "section", "form", "fieldset"].includes(sourceElement.tag) && data.type === "uiux:select") {
                setSelectedId(null);
                setSelectedIds([]);
                previewSelections.current.clear();
                setSelectionCandidates(usages.filter(usage => isEditablePlace(usage)));
                setSelectionWarning(t("ambiguousCanvasTarget"));
                return;
              }
              if (usages.length > 1) {
                const text = typeof data.renderedText === "string" ? data.renderedText.trim() : "";
                const matching = text ? usages.filter((usage) => isEditablePlace(usage) && (
                  usage.text?.trim() === text || usage.props.some((prop) =>
                    ["label", "children", "title"].includes(prop.name) && prop.kind === "string" && String(prop.value).trim() === text)
                )) : [];
                const identity = data.identity;
                const componentDefinition = report?.components.find((component) => component.id === sourceElement.ownerComponent);
                const identityMatches = identity && typeof identity === "object" ? usages.filter((usage) => isEditablePlace(usage) && ["id", "name", "aria-label"].some((name) => {
                  if (typeof identity[name] !== "string") return false;
                  const prop = usage.props.find((item) => item.name === name);
                  if (prop) return prop.kind === "string" && prop.value === identity[name];
                  const fallback = componentDefinition?.props.find((item) => item.name === name)?.defaultValue;
                  return typeof fallback === "string" && fallback === identity[name];
                })) : [];
                const exact = matching.length === 1 && identityMatches.length === 1 && matching[0] !== identityMatches[0]
                  ? [] : matching.length === 1 ? matching : identityMatches.length === 1 ? identityMatches : [];
                if (exact.length !== 1) {
                  setSelectedId(null); setSelectedIds([]);
                  previewSelections.current.clear();
                  setSelectionCandidates(usages.filter(usage => isEditablePlace(usage)));
                  setSelectionWarning(t("ambiguousCanvasTarget"));
                  return;
                }
                target = exact[0]!;
              }
            }
          }
          const logical = logicalAncestor(target);
          if (logical) target = logical;
          if (data.type === "uiux:drop") {
            // The container under the pointer, or the nearest one around it that accepts new content.
            let container: JsxElement | undefined = target;
            while (container && !takesNew(container))
              container = report?.elements.find((element) => element.id === container!.parentId);
            if (!container) {
              setSelectionWarning(t("dropNoContainer"));
              return;
            }
            target = container;
          }
          if (data.type === "uiux:select") {
            canvasPressed.current = true;
            setSelectionWarning("");
            if (data.additive) {
              const next = data.selected === false
                ? selectedIds.filter((id) => id !== target.id)
                : [...new Set([...selectedIds, target.id])];
              setSelectedIds(next);
              if (data.selected === false)
                previewSelections.current.delete(target.id);
              else
                previewSelections.current.set(target.id, {
                  elementId: data.elementId,
                  instanceIndex: Number(data.instanceIndex) || 0,
                });
              setSelectedId(
                data.selected === false
                  ? next.at(-1) ?? null
                  : target.id,
              );
            } else {
              previewSelections.current.clear();
              previewSelections.current.set(target.id, {
                elementId: data.elementId,
                instanceIndex: Number(data.instanceIndex) || 0,
              });
              setSelectedIds([target.id]);
              setSelectedId(target.id);
            }
          } else {
            previewSelections.current.set(target.id, {
              elementId: data.elementId,
              instanceIndex: Number(data.instanceIndex) || 0,
            });
            if (!selectedIds.includes(target.id)) setSelectedIds([target.id]);
            setSelectedId(target.id);
          }
          if (data.type === "uiux:nudge") {
            const direction = String(data.direction);
            if (
              ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
                direction,
              )
            )
              nudgeElement(target, direction, data.fast ? 8 : 1);
            return;
          }
          if (data.type === "uiux:move") {
            // A snapped object can end between two pixels.
            const dx = Math.round(Number(data.dx) * 100) / 100;
            const dy = Math.round(Number(data.dy) * 100) / 100;
            if (
              Number.isFinite(dx) &&
              Number.isFinite(dy) &&
              Math.abs(dx) <= 2000 &&
              Math.abs(dy) <= 2000 &&
              (dx || dy)
            ) {
              placing = true;
              moveOnCanvas(target, dx, dy);
            }
            return;
          }
          if (data.type === "uiux:resize") {
            const frameOf = (value: unknown): Box | null => {
              const box = value as Partial<Box> | null;
              return box && [box.x, box.y, box.width, box.height].every((size) => Number.isFinite(size) && Math.abs(size!) <= 100_000) && box.width! > 0 && box.height! > 0
                ? { x: box.x!, y: box.y!, width: box.width!, height: box.height! } : null;
            };
            const from = frameOf(data.from), to = frameOf(data.to);
            if (from && to && /^(?:[ns][ew]?|[ew])$/.test(String(data.handle))) {
              placing = true;
              placeOnCanvas(movedGroup(target), { resize: { from, to, handle: data.handle as Handle } });
            }
            return;
          }
          if (data.type === "uiux:edit-text") {
            // The text tool looks for text only. A double click opens what the object has.
            if (data.double && target.tag === "img" && target.operations.includes("prop")) setPicturePlace({ element: target, position: null });
            else editTextOnCanvas(target);
            return;
          }
          if (data.type === "uiux:delete") {
            removeSelectedElement(target);
            return;
          }
          if (data.type === "uiux:drop") {
            const component = report?.components.find(
              (candidate) => candidate.id === data.componentId,
            );
            const beside = data.beside as { elementId?: unknown; version?: unknown; position?: unknown } | null;
            const nextId = typeof beside?.elementId === "string" ? renderedIds.current.toCurrent(beside.elementId, beside.version) : null;
            const next = report?.elements.find((element) => element.id === nextId);
            const neighbour = next && (singleUsage(next) ?? next);
            const position: InsertPosition = neighbour && takesNeighbour(neighbour) && (beside?.position === "before" || beside?.position === "after") ? beside.position : "inside";
            const place = position === "inside" ? target : neighbour!;
            if (component) stageDroppedComponent(place, component, position);
            else if (typeof data.tag === "string" && data.tag)
              stageDroppedElement(place, data.tag, position);
          }
        }
      }
      } finally {
        // A drop that cannot be applied returns to its saved place.
        if ((data?.type === "uiux:move" || data?.type === "uiux:resize") && !placing) cancelPlacement();
      }
    };
    // What follows a click or an edit has to find the new state, not the previous one.
    const receive = (event: MessageEvent) => ["uiux:select", "uiux:marquee", "uiux:context", "uiux:text"].includes(event.data?.type)
      ? flushSync(() => handler(event)) : handler(event);
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [
    preview,
    report,
    designTarget,
    language,
    selectedIds,
    selectedId,
    checkpoint,
    draftOpen,
    draftCount,
    busy,
    activeTabId,
    previewState,
    canvasScale,
  ]);
  useEffect(() => {
    sendMode();
  }, [mode, preview, frameSrc, language, interacting, tool]);
  // The whole-app preview can reach real services, so only a component opened in Design takes clicks.
  useEffect(() => setInteracting(false), [designTarget, activeTabId]);
  useEffect(() => {
    if (preview && preview.kind !== "next") setPreviewState("starting");
  }, [frameSrc, preview?.kind]);
  useEffect(() => {
    if (!preview || preview.kind === "next" || previewState !== "starting") return;
    const timer = window.setTimeout(() => {
      setPreviewState("error");
      setError(t("previewTimeout"));
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [previewState, frameSrc, preview?.url, preview?.kind, language]);
  async function restoreDraftState() {
    if (!report?.projectRoot) return;
    try {
      const result = await api<{
        open: boolean;
        count?: number;
        canRedo?: boolean;
        files?: string[];
        history?: { applied: DraftChange[]; undone: DraftChange[] };
        analysis?: AnalysisReport;
      }>("draft/state", { expectedProject: report.projectRoot });
      if (!result.open || !result.analysis) return;
      applyReport(result.analysis);
      setDraftOpen(true);
      setDraftFiles(Array.isArray(result.files) ? result.files : []);
      setChangeEntries(result.history?.applied ?? []);
      setUndoneChanges(result.history?.undone ?? []);
      setDraftCount(result.count ?? 0);
      setDraftRedo(result.canRedo ?? false);
      setDraftPreviewStale(true);
      setDraftRecovered(true);
      flash(language === "id" ? "Draft dipulihkan" : "Draft recovered");
    } catch {
      // No recoverable draft for this project.
    }
  }
  useEffect(() => {
    void restoreDraftState();
  }, [report?.projectRoot]);
  useEffect(() => {
    if (!preview || preview.kind === "next" || previewState !== "ready" || !draftOpen || !draftPreviewStale || tabSwitching) return;
    scheduleDraftPreview();
  }, [preview, previewState, draftOpen, draftPreviewStale, tabSwitching]);
  useEffect(() => {
    if (!preview || preview.kind === "next" || !report || pageTabs.length > 0) return;
    openTab(route || "/");
  }, [preview, report?.projectRoot, pageTabs.length]);
  const tabProjectRoot = useRef<string | null>(null);
  useEffect(() => {
    const root = report?.projectRoot ?? null;
    if (tabProjectRoot.current === root) return;
    tabProjectRoot.current = root;
    codeRequest.current += 1;
    setPageTabs([]);
    setActiveTabId(null);
    setDraftFiles([]);
    setSource("");
    setCodeFile("");
    setCodeRevealLine(null);
    setCodeAnchorStale(false);
  }, [report?.projectRoot]);
  function requestCodeSource(file: string, anchor?: SourceAnchor | null) {
    const request = ++codeRequest.current;
    setSource("");
    setCodeFile(file);
    setCodeRevealLine(null);
    setCodeAnchorStale(false);
    setCodeSearch("");
    setCodeSearchOpen(false);
    void api<{ source: string; hash: string }>("source?file=" + encodeURIComponent(file)).then(value => {
      if (request !== codeRequest.current) return;
      setSource(value.source);
      setCodeAnchorStale(!!anchor && anchor.hash !== value.hash);
      setCodeRevealLine(anchor?.hash === value.hash ? anchor.line : null);
    }, (error: unknown) => {
      if (request === codeRequest.current) setError(error instanceof Error ? error.message : String(error));
    });
    return request;
  }
  useEffect(() => {
    if (mode !== "code" || !selected) return;
    const request = requestCodeSource(selected.source.file, { line: selected.source.line, hash: selected.hash });
    return () => { if (request === codeRequest.current) codeRequest.current += 1; };
  }, [mode, selectedId, selected?.source.file, selected?.source.line, selected?.hash]);
  useEffect(() => {
    const viewport = codeViewport.current;
    const line = codeSource.current?.querySelector("[data-source-anchor]");
    if (mode !== "code" || !viewport || !line || codeSearchOpen && codeSearch) return;
    viewport.scrollTop += line.getBoundingClientRect().top - viewport.getBoundingClientRect().top - viewport.clientHeight / 3;
  }, [source, codeRevealLine, mode, codeSearch, codeSearchOpen]);
  useEffect(() => {
    if (!error) return;
    setLogs((current) => [...current, `[error] ${error}`].slice(-200));
  }, [error]);
  useEffect(() => {
    if (!report) return;
    const warnings = report.warnings.map((warning) => `[warning] ${warning}`);
    if (warnings.length === 0) return;
    setLogs((current) => [...current, ...warnings.filter((warning) => !current.includes(warning))].slice(-200));
  }, [report?.analyzedAt]);
  useEffect(() => {
    if (!report?.projectRoot) return;
    try {
      const raw = localStorage.getItem(`uiux-console:${report.projectRoot}`);
      if (raw) setLogs(JSON.parse(raw) as string[]);
    } catch {
      // Console persistence is best-effort.
    }
  }, [report?.projectRoot]);
  useEffect(() => {
    if (!report?.projectRoot) return;
    try {
      localStorage.setItem(`uiux-console:${report.projectRoot}`, JSON.stringify(logs.slice(-200)));
    } catch {
      // Storage may be unavailable.
    }
  }, [logs, report?.projectRoot]);
  useEffect(() => {
    if (screen !== "studio") return;
    const handler = (event: KeyboardEvent) => {
      if (modal) return;
      const action = studioAction(event);
      // A field applies what is being typed first, and then Save includes it.
      if (isTyping(event.target) && action !== "save") return;
      if (!action || mode !== "design" && !["save", "undo", "redo"].includes(action)) return;
      // Text that someone selected on the page is copied by the browser.
      if (action === "copy" && !getSelection()?.isCollapsed) return;
      event.preventDefault();
      if (!event.repeat || action === "undo" || action === "redo") afterCanvas.current(() => runAction.current(action));
    };
    // Holding Space moves the page in the canvas. The canvas does not take focus, so its frame has to be told.
    const pan = (held: boolean) => (event: KeyboardEvent) => {
      if (event.key !== " " || held && (event.repeat || modal || mode !== "design" || isTyping(event.target) || (event.target as HTMLElement).closest?.("button,a,summary,[role=tab],[role=treeitem]"))) {
        if (event.key === " " && event.repeat && (event.target === document.body)) event.preventDefault();
        return;
      }
      if (held) event.preventDefault();
      postToCanvas({ type: "uiux:pan", held });
    };
    const press = pan(true), release = pan(false);
    window.addEventListener("keydown", handler);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
    };
  }, [screen, mode, modal, preview]);

  useEffect(() => {
    setSelectedIds((current) => {
      if (!selectedId) return [];
      return current.includes(selectedId) ? current : [selectedId];
    });
  }, [selectedId]);
  useEffect(() => {
    if (!selected) return;
    void api<{
      source: string;
    }>("source?file=" + encodeURIComponent(selected.source.file))
      .then((value) => setSource(value.source))
      .catch((err) => setError(err.message));
  }, [selectedId, report?.analyzedAt]);
  useEffect(() => {
    sendCanvasSelection();
  }, [selectedId, report?.analyzedAt, selectedIds.join("|"), preview, canvasScale]);
  useEffect(() => {
    const candidate = duplicateCandidates[0];
    if (!candidate) {
      setDuplicateIdentity("");
      setDuplicateValue("");
      return;
    }
    setDuplicateIdentity(candidate.key);
    setDuplicateValue(String(freeIdentity(candidate)));
  }, [duplicateCandidates]);
  useEffect(() => {
    // The other screens have their own keys. A React element stays selected behind them.
    if (screen !== "studio") return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const tablist = target.closest?.("[role=tablist]");
      if (
        tablist &&
        ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
      ) {
        const tabs = Array.from(
          tablist.querySelectorAll<HTMLButtonElement>("[role=tab]"),
        );
        const index = tabs.indexOf(target as HTMLButtonElement);
        if (index >= 0) {
          event.preventDefault();
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? tabs.length - 1
                : (index +
                    (event.key === "ArrowRight" ? 1 : -1) +
                    tabs.length) %
                  tabs.length;
          tabs[next]?.focus();
          tabs[next]?.click();
          return;
        }
      }
      if (modal) return;
      // Nothing on the page has focus, so the key may belong to a click that is still on its way.
      const afterClick = mode === "design" && target === document.body;
      const typing =
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (
        !typing &&
        !event.repeat &&
        (selected || afterClick) &&
        ["Delete", "Backspace"].includes(event.key)
      ) {
        event.preventDefault();
        afterCanvas.current(() => selectionKeys.current.remove());
        return;
      }
      if (
        !typing &&
        mode === "design" &&
        (selected || afterClick) &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          event.key,
        )
      ) {
        event.preventDefault();
        const { key } = event, step = event.ctrlKey || event.metaKey ? 8 : 1;
        afterCanvas.current(() => selectionKeys.current.nudge(key, step));
        return;
      }
      if (event.key === "Escape") {
        if (canvasGesture.current || draggingPalette) {
          postToCanvas({ type: "uiux:cancel" });
          return;
        }
        afterCanvas.current(() => selectionKeys.current.clear());
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [screen, mode, modal, draggingPalette, selectedId, selectedIds, report?.analyzedAt, busy, checkpoint, draftOpen, draftCount, activeTabId]);
  // After a press on the canvas, Tab hides or shows the panels. Elsewhere it keeps moving focus.
  useEffect(() => {
    if (screen !== "studio" || mode !== "design" || modal) return;
    const onPointer = (event: PointerEvent) => { canvasPressed.current = !!(event.target as HTMLElement).closest(".canvas-area"); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey || !canvasPressed.current) return;
      if (event.shiftKey || (event.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) { canvasPressed.current = false; return; }
      event.preventDefault();
      panels.toggleAll();
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [screen, mode, modal, panels.left, panels.right]);
  useEffect(() => {
    if (busy) return;
    const edit = panelEdits.current.shift();
    if (edit) return runPanelEdit(edit);
    setPendingValues((values) => Object.keys(values).length ? {} : values);
    if ((draftOpen ? draftCount > 0 : checkpoint) && pendingUndo.current) {
      pendingUndo.current = false;
      void undo();
    } else if (pendingSave.current) {
      pendingSave.current = false;
      if (draftOpen && draftCount > 0) void saveDraft();
    }
  }, [busy, checkpoint, draftOpen, draftCount]);
  function sendMode() {
    if (preview) {
      frame.current?.contentWindow?.postMessage(
        {
          type: "uiux:mode",
          mode: interacting ? "interact" : "design",
          tool,
        },
        new URL(preview.url).origin,
      );
      sendCanvasSelection();
    }
  }
  function postToCanvas(message: Record<string, unknown>) {
    if (preview) frame.current?.contentWindow?.postMessage(message, new URL(preview.url).origin);
  }
  function cancelPlacement(token = 0) {
    postToCanvas({ type: "uiux:place-cancel", token });
  }
  function componentUsages(element: JsxElement) {
    return (report?.elements ?? []).filter(
      (candidate) =>
        candidate.componentId === element.ownerComponent &&
        (!designTarget
          ? candidate.parentId !== null && candidate.ownerComponent !== undefined
          : candidate.ownerComponent === designTarget),
    );
  }
  function singleUsage(element: JsxElement) {
    if (!element.ownerComponent || element.ownerComponent === designTarget) return null;
    const usages = componentUsages(element);
    return usages.length === 1 ? usages[0]! : null;
  }
  /** Where an object is drawn in the open page. Components are found through what they render. */
  function canvasItem(element: JsxElement): CanvasItem {
    const position = previewSelections.current.get(element.id) ?? { elementId: element.id, instanceIndex: 0 };
    const component = !/^[a-z]/.test(element.tag);
    return {
      elementId: position.elementId,
      rendered: renderedIds.current.toRendered(position.elementId),
      instanceIndex: position.instanceIndex,
      component,
      roots: component && element.componentId
        ? (report?.elements ?? [])
            .filter((item) => item.ownerComponent === element.componentId && item.parentId === null)
            .map((item) => ({ elementId: item.id, rendered: renderedIds.current.toRendered(item.id) }))
        : undefined,
    };
  }
  const isMovable = (element: JsxElement) =>
    ["EDITABLE", "LIMITED"].includes(element.editability) && element.operations.includes("style");
  function sendCanvasSelection(readyToken?: number) {
    if (!preview || !frame.current) return;
    const sourceIds =
      selectedId && !selectedIds.includes(selectedId)
        ? [selectedId]
        : selectedIds;
    const items = sourceIds.flatMap((id) => report?.elements.find((element) => element.id === id) ?? []);
    const primary = items.find((item) => item.id === selectedId);
    postToCanvas({
      type: "uiux:select-many",
      scale: canvasScale,
      selections: items.map((item) => ({ ...canvasItem(item), name: item.tag, movable: isMovable(item) })),
      primary: primary ? canvasItem(primary) : null,
      placeKey: selectedIds.join("|"),
      readyToken,
      scroll: readyToken === undefined ? undefined : [...(activeTabId && scrollPositions.current.get(activeTabId) || new Map<string, ScrollPosition>()).values()],
    });
  }
  async function openProject(projectPath = path) {
    await act(async () => {
      const value = await api<AnalysisReport>("open", { path: projectPath });
      applyReport(value);
      setPreview(null);
      setDesignTarget(null);
      setPreviewState("stopped");
      setPatch(null);
      setCheckpoint(false);
      setScreen("analysis");
    });
  }
  async function startApprovedPreview() {
    setPreviewState("starting");
    try {
      let value: Preview | undefined;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        try {
          value = await api<Preview>("preview/start", { approved: true, expectedProject: report?.projectRoot });
          break;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (attempt === 5 || !/Another operation is still running/i.test(message)) throw error;
          await new Promise((resolve) => window.setTimeout(resolve, 300));
        }
      }
      if (!value) throw new Error("Preview did not start.");
      setPreview(value);
      setDesignTarget(null);
      setModal(null);
      setScreen("studio");
      if (value.kind === "next") {
        setPreviewState("ready");
        return;
      }
      const activeComponent = pageTabs.find(tab => tab.id === activeTabId && tab.kind === "design");
      if (activeComponent) await activateTab(activeComponent, undefined, value);
      void restoreDraftState();
    } catch (err) {
      setPreview(null);
      setDesignTarget(null);
      setPreviewState("error");
      throw err;
    }
  }
  async function browse(target: "open" | "create") {
    await act(async () => {
      const value = await api("pick-directory", {});
      if (value.unavailable) setError(t("pickerUnavailable"));
      if (value.path) {
        if (target === "open") setPath(value.path);
        else setForm((f) => ({ ...f, parentDirectory: value.path }));
      }
    });
  }
  function logicalAncestor(element: JsxElement): JsxElement | null {
    if (/Date|Calendar|Range|Period/.test(element.tag) && element.parentId) return element;
    const elements = report?.elements;
    if (!elements) return null;
    const byId = new Map(elements.map((candidate) => [candidate.id, candidate]));
    let current = element;
    for (let depth = 0; depth < 6 && current.parentId; depth += 1) {
      const parent = byId.get(current.parentId);
      if (!parent) break;
      if (
        (parent.tag.includes(".") || /Date|Calendar|Range|Period/.test(parent.tag)) &&
        parent.operations.includes("style") &&
        ["EDITABLE", "LIMITED"].includes(parent.editability)
      ) {
        return parent;
      }
      current = parent;
    }
    return null;
  }

  function isSharedImplementation(element: JsxElement) {
    const owner = report?.components.find((component) => component.id === element.ownerComponent);
    const routeOwner = !!owner && !!report?.routes.some((route) => route.file === owner.source.file) && ((owner.name === "App" && owner.references.length <= 1) || !!owner.defaultExported);
    return !!owner && !routeOwner && element.sourceOwnership === "shared-component";
  }
  async function editElement(
    element: JsxElement,
    operation: PatchRequest["operation"],
    extra: Partial<PatchRequest> = {},
  ) {
    const oldIds = new Set(report?.elements.map((candidate) => candidate.id));
    const shared = isSharedImplementation(element);
    await act(async () => {
      const value = await api<{
        patch: SourcePatch;
        analysis: AnalysisReport;
        count: number;
        canRedo: boolean;
        files: string[];
      }>("draft/edit", {
        file: element.source.file,
        elementId: element.id,
        expectedHash: element.hash,
        operation,
        scope: shared ? "shared" : "instance",
        confirmScope: shared,
        ...extra,
      });
      applyReport(value.analysis, value.patch);
      setDraftFiles(value.files);
      recordChange(value.patch, element.tag, operation);
      if (operation === "remove") {
        setSelectedId(null);
        setSelectedIds([]);
        previewSelections.current.clear();
      }
      if (operation === "insert" && extra.insertComponent) {
        const insertedTag = extra.insertComponent?.name ?? extra.name;
        const candidates = value.analysis.elements.filter(
          (candidate) =>
            candidate.source.file === element.source.file &&
            candidate.tag === insertedTag,
        );
        const newCandidates = candidates.filter((candidate) => !oldIds.has(candidate.id));
        const inserted = newCandidates.length === 1 ? newCandidates[0] : undefined;
        if (inserted) {
          setSelectedId(inserted.id);
          setInspectorTab("props");
        }
      } else if (operation === "insert" && typeof extra.name === "string") {
        const at = value.patch.created?.[0]?.[0];
        const inserted = value.analysis.elements.find((candidate) => candidate.source.file === element.source.file && candidate.source.start === at);
        if (inserted) {
          setSelectedId(inserted.id);
          setSelectedIds([inserted.id]);
          previewSelections.current.clear();
          setInspectorTab("design");
        }
      }
      setDraftOpen(true);
      setDraftCount(value.count);
      setDraftRedo(value.canRedo);
      setDraftPreviewStale(true);
      scheduleDraftPreview();
    });
  }
  async function stage(
    operation: PatchRequest["operation"],
    extra: Partial<PatchRequest> = {},
  ) {
    if (selected) await editElement(selected, operation, extra);
  }
  function removeSelectedElement(element: JsxElement) {
    if (busy) return;
    if (selectedElements.length > 1 && selectedIds.includes(element.id)) {
      void removeSelection(selectedElements);
      return;
    }
    if (element.operations.includes("remove")) void editElement(element, "remove");
  }
  async function removeSelection(group: JsxElement[]) {
    const problem = group.some((item) => !item.operations.includes("remove")) ? "deleteLocked"
      : new Set(group.map((item) => item.source.file)).size > 1 ? "deleteSameScreen" : null;
    if (problem) {
      setSelectionWarning(t(problem));
      return;
    }
    await act(async () => {
      const result = await api<{ analysis: AnalysisReport; patch: SourcePatch; count: number; canRedo: boolean; files: string[] }>("draft/edit-group", {
        operation: "remove",
        items: group.map((element) => {
          const shared = isSharedImplementation(element);
          return { file: element.source.file, elementId: element.id, expectedHash: element.hash, scope: shared ? "shared" : "instance", confirmScope: shared };
        }),
      });
      applyReport(result.analysis, result.patch);
      setDraftFiles(result.files);
      recordChange(result.patch, "selection", "remove");
      setSelectedId(null); setSelectedIds([]);
      previewSelections.current.clear();
      setDraftOpen(true); setDraftCount(result.count); setDraftRedo(result.canRedo); setDraftPreviewStale(true);
      scheduleDraftPreview();
    });
  }
  async function discard() {
    await act(async () => {
      await api("discard", {});
      setPatch(null);
      setModal(null);
      flash(t("discarded"));
    });
  }
  async function apply() {
    if (!patch) return;
    await act(async () => {
      const value = await api("apply", { patchId: patch.id, approved: true });
      applyReport(value.analysis);
      setPatch(null);
      setCheckpoint(true);
      setModal(null);
      flash(t("applied"));
    });
  }
  async function undo() {
    if (draftOpen) {
      await act(async () => {
        const result = await api<{ analysis: AnalysisReport; patch: SourcePatch; count: number; canRedo: boolean; files: string[] }>("draft/undo", {});
        applyReport(result.analysis, result.patch);
        setDraftFiles(result.files);
        setDraftCount(result.count); setDraftRedo(result.canRedo); setDraftPreviewStale(true);
        setChangeEntries((entries) => {
          const last = entries.at(-1);
          if (last) setUndoneChanges((undone) => [last, ...undone]);
          return entries.slice(0, -1);
        });
        if (result.patch.file !== pageTabs.find((tab) => tab.id === activeTabId)?.file)
          flash(t("undoneIn").replace("{file}", result.patch.file));
        scheduleDraftPreview();
      });
      return;
    }
    await act(async () => {
      const value = await api<{ analysis: AnalysisReport; preservedPreview?: boolean }>("undo", { approved: true });
      applyReport(value.analysis);
      setCheckpoint(false);
      setPatch(null);
      if (!value.preservedPreview && preview && frame.current) {
        setPreviewState("starting");
        frame.current.src = frame.current.src;
      }
      flash(t("undone"));
    });
  }
  function requestUndo() {
    if (busy) {
      pendingUndo.current = true;
      return;
    }
    if (draftOpen ? draftCount > 0 : checkpoint) void undo();
  }
  async function redoDraft() {
    if (!draftOpen || !draftRedo) return;
    await act(async () => {
      const result = await api<{ analysis: AnalysisReport; patch: SourcePatch; count: number; canRedo: boolean; files: string[] }>("draft/redo", {});
      applyReport(result.analysis, result.patch);
      setDraftFiles(result.files);
      setDraftCount(result.count); setDraftRedo(result.canRedo); setDraftPreviewStale(true);
      setUndoneChanges((undone) => {
        const next = undone[0];
        if (next) setChangeEntries((entries) => [...entries, next]);
        return undone.slice(1);
      });
      if (result.patch.file !== pageTabs.find((tab) => tab.id === activeTabId)?.file)
          flash(t("redoneIn").replace("{file}", result.patch.file));
        scheduleDraftPreview();
    });
  }
  async function refreshDraftPreview() {
    if (navigatingTab.current) return;
    await act(async () => {
      // A page that is still loading misses a hot update and would keep showing the old source.
      const result = await api<{ hot: boolean }>("draft/preview", {
        reload: localPlacement.current || latest.current.previewState !== "ready",
      });
      if (navigatingTab.current) return;
      setDraftPreviewStale(false);
      if (!result.hot && preview && frame.current && frameSrc) {
        const url = new URL(frameSrc);
        url.searchParams.set("__draft", String(Date.now()));
        frame.current.src = url.toString();
      }
    });
  }
  function scheduleDraftPreview() {
    if (!preview) return;
    if (draftPreviewTimer.current !== null) window.clearTimeout(draftPreviewTimer.current);
    draftPreviewTimer.current = window.setTimeout(() => {
      draftPreviewTimer.current = null;
      void refreshDraftPreview();
    }, 350);
  }
  const applyDraftSummary = (result: DraftSummary) => {
    const open = result.count > 0 || result.canRedo;
    setDraftOpen(open);
    setDraftCount(result.count);
    setDraftRedo(result.canRedo);
    setDraftPreviewStale(false);
    setDraftFiles(result.files);
    setChangeEntries(result.history?.applied ?? []);
    setUndoneChanges(result.history?.undone ?? []);
    if (!open) setDraftRecovered(false);
  };
  async function commitDraft(file?: string, build = false) {
    let saved: (DraftSummary & { analysis: AnalysisReport; rebased?: string[]; build?: BuildResult }) | undefined;
    if (draftPreviewTimer.current !== null) {
      window.clearTimeout(draftPreviewTimer.current);
      draftPreviewTimer.current = null;
    }
    await act(async () => {
      const result = await api<NonNullable<typeof saved>>("draft/commit", { approved: true, file, build });
      applyReport(result.analysis);
      applyDraftSummary(result);
      setCheckpoint(false);
      saved = result;
      flash(result.rebased?.length ? t("draftSavedRebased") : language === "id" ? "Draft disimpan ke source" : "Draft saved to source");
    });
    return saved;
  }
  async function saveDraft(file?: string): Promise<boolean> {
    return !!(await commitDraft(file));
  }
  async function saveAndBuild() {
    setBuildStatus({
      state: "running",
      message: language === "id" ? "Build berjalan…" : "Build running…",
    });
    try {
      const result = draftOpen && draftCount > 0
        ? (await commitDraft(undefined, true))?.build
        : await api<BuildResult>("build", { expectedProject: report?.projectRoot, approved: true });
      if (!result) {
        setBuildStatus({ state: "error", message: t("buildSkippedDraft") });
        return;
      }
      setBuildStatus({
        state: result.ok ? "success" : "error",
        message: result.ok
          ? `${language === "id" ? "Build berhasil" : "Build succeeded"} · ${(result.durationMs / 1000).toFixed(1)}s`
          : result.code === null ? (language === "id" ? "Build gagal" : "Build failed")
            : `${language === "id" ? "Build gagal" : "Build failed"} · exit ${result.code}`,
        output: result.output,
      });
      flash(
        result.ok
          ? language === "id" ? "Build berhasil" : "Build succeeded"
          : language === "id" ? "Build gagal — lihat detail" : "Build failed — see details",
      );
    } catch (caught) {
      setBuildStatus({
        state: "error",
        message: caught instanceof Error ? caught.message : String(caught),
      });
    }
  }
  async function discardDraft(file?: string): Promise<boolean> {
    if (draftPreviewTimer.current !== null) {
      window.clearTimeout(draftPreviewTimer.current);
      draftPreviewTimer.current = null;
    }

    let discarded = false;
    await act(async () => {
      const result = await api<DraftSummary & { analysis: AnalysisReport }>("draft/discard", { file });
      applyReport(result.analysis);
      applyDraftSummary(result);
      setSelectedId(null); setSelectedIds([]); previewSelections.current.clear();
      flash(t("discarded"));
      discarded = true;
    });
    return discarded;
  }
  async function createProject() {
    await act(async () => {
      const result = await api("create", { ...form, approved: true });
      applyReport(result.analysis);
      setCheckpoint(false);
      setPatch(null);
      setPreview(null);
      setDesignTarget(null);
      setPreviewState("stopped");
      setScreen("analysis");
      setWizardStep(0);
    });
  }
  const themeControl = (
    <select
      className="quiet-select theme-select"
      aria-label={t("theme")}
      value={theme}
      onChange={(e) => setTheme(e.target.value)}
    >
      <option value="light">{t("light")}</option>
      <option value="dark">{t("dark")}</option>
      <option value="system">{t("system")}</option>
    </select>
  );
  const languageControl = (
    <select
      className="quiet-select language-select"
      aria-label={t("language")}
      value={language}
      onChange={(e) => switchLanguage(e.target.value as "en" | "id")}
    >
      <option value="en">EN</option>
      <option value="id">ID</option>
    </select>
  );
  const commonHeader = (
    <header className="main-header">
      <button className="brand" onClick={() => setScreen("home")}>
        <span className="brand-icon">
          <Icon name="code" size={21} />
        </span>
        <span>
          React <strong>UI/UX Tool</strong>
        </span>
        <Badge>0.1</Badge>
      </button>
      <div className="header-end">
        <span className="local-indicator">
          <i />
          {t("local")}
        </span>
        {languageControl}
        {themeControl}
        <button className="button" onClick={() => setModal("history")}>{t("changeHistory")}</button>
        <button
          className="icon-button"
          onClick={openGuide}
          aria-label={t("help")}
        >
          <Icon name="help" />
        </button>
      </div>
    </header>
  );
  const normalizedSearch = pageSearch.trim().toLowerCase();
  const normalizedComponentSearch = componentSearch.trim().toLowerCase();
  const projectCatalog = useMemo(() => {
    const routeFiles = new Set(
      (report?.routes || []).map((route) =>
        route.file.replaceAll("\\", "/"),
      ),
    );
    return (report?.components || [])
      .map((component) => ({
        component,
        rank: reusableComponentRank(component, routeFiles),
      }))
      .filter(
        (
          item,
        ): item is {
          component: AnalysisReport["components"][number];
          rank: number;
        } =>
          item.rank !== null &&
          item.component.exported &&
          (!normalizedComponentSearch ||
            item.component.name.toLowerCase().includes(normalizedComponentSearch) ||
            item.component.source.file.toLowerCase().includes(normalizedComponentSearch)),
      )
      .sort(
        (left, right) =>
          left.rank - right.rank ||
          left.component.name.localeCompare(right.component.name) ||
          left.component.source.file.localeCompare(right.component.source.file),
      )
      .map((item) => item.component)
      .slice(0, 120);
  }, [report?.components, report?.routes, normalizedComponentSearch]);
  const selectedDuplicate = duplicateCandidates.find(
    (candidate) => candidate.key === duplicateIdentity,
  );
  const searchedFiles = useMemo(
    () =>
      normalizedSearch
        ? (report?.files || [])
            .filter((file) =>
              file.file.toLowerCase().includes(normalizedSearch),
            )
            .slice(0, 150)
        : [],
    [normalizedSearch, report?.files],
  );
  /** Fields stay usable while a change is being written; the next change waits for it. */
  const canEdit = !!selected && !["READ_ONLY", "UNRESOLVED", "ERROR"].includes(selected.editability);
  const stateLabel = (state: string) =>
    t(
      state === "EDITABLE"
        ? "editable"
        : state === "LIMITED"
          ? "limited"
          : state === "READ_ONLY"
            ? "readOnly"
            : "unresolved",
    );
  const stateDescription = (state: string) =>
    t(
      state === "EDITABLE"
        ? "editableMeaning"
        : state === "LIMITED"
          ? "limitedMeaning"
          : state === "READ_ONLY"
            ? "readOnlyMeaning"
            : "unresolvedMeaning",
    );
  const componentKey = (component: AnalysisReport["components"][number]) => `component:${component.source.file}#${component.name}`;
  const activeTab = pageTabs.find((tab) => tab.id === activeTabId);
  const firstFile = report?.routes.find((item) => item.path === "/")?.file ?? report?.files.find((file) => /(^|\/)App\.[jt]sx?$/.test(file.file))?.file ?? report?.elements[0]?.source.file ?? "";
  const shownLayerFile = report?.files.some((file) => file.file === layerFile) ? layerFile : firstFile;
  useEffect(() => { if (activeTab?.file) setLayerFile(activeTab.file); }, [activeTabId]);
  useEffect(() => { if (selected) setLayerFile(selected.source.file); }, [selectedId]);
  // A newly shown file opens its components; a selected element opens everything around it.
  useEffect(() => {
    const keys = (componentsByFile.get(shownLayerFile) ?? []).slice(0, 12).map(componentKey);
    for (const element of allElements)
      if (element.source.file === shownLayerFile && element.children.length && !(element.parentId && elementById.has(element.parentId))) keys.push(`element:${element.id}`);
    setExpandedNodes((current) => new Set([...current, ...keys]));
  }, [shownLayerFile, report?.projectRoot]);
  useEffect(() => {
    if (!selected) return;
    const keys: string[] = [];
    if (ownerDefinition) keys.push(componentKey(ownerDefinition));
    for (let parent = selected.parentId ? elementById.get(selected.parentId) : undefined; parent; parent = parent.parentId ? elementById.get(parent.parentId) : undefined)
      keys.push(`element:${parent.id}`);
    setExpandedNodes((current) => keys.every((key) => current.has(key)) ? current : new Set([...current, ...keys]));
    const frameId = requestAnimationFrame(() => layerList.current?.querySelector('[role="treeitem"].selected')?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frameId);
  }, [selectedId, leftTab]);
  const openLayers = (component: AnalysisReport["components"][number]) => {
    openDesignTab(component);
    setLayerFile(component.source.file);
    setExpandedNodes((current) => new Set([...current, componentKey(component)]));
    setLeftTab("layers");
  };
  const toggleExpanded = (key: string) =>
    setExpandedNodes((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleDirectory = (directory: string) => {
    const key = `dir:${directory}`;
    if (expandedNodes.has(key)) {
      toggleExpanded(key);
      return;
    }
    toggleExpanded(key);
    if (treeChildren[directory]) return;
    setTreeLoading((current) => new Set(current).add(directory));
    void api<ProjectTreeResult>("tree?path=" + encodeURIComponent(directory))
      .then((value) => {
        setTreeChildren((current) => ({
          ...current,
          [directory]: value.entries,
        }));
        if (value.truncated)
          setTreeTruncated((current) => new Set(current).add(directory));
      })
      .catch((err) => setError(err.message))
      .finally(() =>
        setTreeLoading((current) => {
          const next = new Set(current);
          next.delete(directory);
          return next;
        }),
      );
  };
  const openSourceFile = (file: string, anchor?: SourceAnchor | null) => {
    setMode("code");
    const first = anchor === undefined ? allElements.find((element) => element.source.file === file) : undefined;
    setSelectedId(first?.id || null);
    if (anchor !== undefined) {
      setSelectedIds([]);
      previewSelections.current.clear();
    }
    if (!first || first.id === selectedId && mode === "code") {
      requestCodeSource(file, anchor ?? (first ? { line: first.source.line, hash: first.hash } : null));
    }
  };
  function stageDroppedElement(element: JsxElement, id: string, position: InsertPosition = "inside") {
    const item = newElement(id);
    if (!item) return;
    setSelectedId(element.id);
    if (item.tag === "img") return setPicturePlace({ element, position });
    setPendingInsert(t(item.label));
    const className = usualClass(report?.elements ?? [], element.source.file, item);
    void editElement(element, "insert", {
      name: item.tag,
      value: item.text ?? "",
      position,
      insertProps: [...(item.props ?? []), ...(className === undefined ? [] : [{ name: "className", value: className }])],
    }).finally(() => setPendingInsert(""));
  }
  function usePicture({ file, alt, width }: ChosenPicture) {
    if (!picturePlace) return;
    const { element, position } = picturePlace;
    setPicturePlace(null);
    void (position
      ? editElement(element, "insert", { name: "img", image: file, position, insertProps: [{ name: "alt", value: alt }, ...(width ? [{ name: "width", value: width }] : [])] })
      : editElement(element, "prop", { name: "src", image: file }));
  }
  function stageDroppedComponent(
    element: JsxElement,
    component: AnalysisReport["components"][number],
    position: InsertPosition = "inside",
  ) {
    setSelectedId(element.id);
    setPendingInsert(component.name);
    const insertProps: NonNullable<PatchRequest["insertProps"]> = [];
    const label = component.props.find((prop) => prop.name === "label" && (!prop.options || prop.options.includes("New button")));
    if (component.name === "Button" && label)
      insertProps.push({ name: "label", value: "New button" });
    // Reuse an unambiguous literal styling choice already used in this file.
    for (const name of ["variant", "size", "className"]) {
      const contract = component.props.find((prop) => prop.name === name);
      if (!contract) continue;
      const values = new Set((report?.elements ?? [])
        .filter((usage) => usage.componentId === component.id && usage.source.file === element.source.file && !usage.dynamic)
        .flatMap((usage) => usage.props.filter((prop) => prop.name === name && prop.kind === "string" && typeof prop.value === "string").map((prop) => prop.value as string)));
      if (values.size === 1) {
        const value = [...values][0];
        if (!contract.options || contract.options.includes(value)) insertProps.push({ name, value });
      }
    }
    void editElement(element, "insert", {
      name: component.name,
      position,
      insertProps,
      insertComponent: {
        name: component.name,
        sourceFile: component.source.file,
        defaultExported: !!component.defaultExported,
      },
    }).finally(() => setPendingInsert(""));
  }
  function currentOffset(element: JsxElement, property: string) {
    const currentProperty = element.props.find(
      (prop) => prop.name === `style.${property}`,
    );
    const current = Number.parseFloat(
      String(currentProperty?.value ?? currentProperty?.expression ?? "0"),
    );
    return Number.isFinite(current) ? current : 0;
  }
  /** Writes inline styles in one step. All objects must be in the same source file. */
  function sendStyles(changes: { element: JsxElement; name: string; value: string | number }[]) {
    const items = changes.map(({ element, name, value }) => {
      const shared = isSharedImplementation(element);
      return {
        file: element.source.file,
        elementId: element.id,
        expectedHash: element.hash,
        name,
        value,
        scope: shared ? "shared" : "instance",
        confirmScope: shared,
      };
    });
    const single = items.length === 1;
    return api<{ analysis: AnalysisReport; patch: SourcePatch; count: number; canRedo: boolean; files: string[] }>(
      single ? "draft/edit" : "draft/edit-group",
      single ? { ...items[0], operation: "style" } : { items },
    );
  }
  function styleObjects(targets: JsxElement[], styles: Array<[string, string | number]>) {
    if (new Set(targets.map((item) => item.source.file)).size > 1) return setSelectionWarning(t("groupSameScreen"));
    void act(async () => {
      const result = await sendStyles(targets.flatMap((element) => styles.map(([name, value]) => ({ element, name, value }))));
      applyReport(result.analysis, result.patch);
      setDraftFiles(result.files);
      recordChange(result.patch, targets.length === 1 ? targets[0]!.tag : "selection", "style");
      setDraftOpen(true); setDraftCount(result.count); setDraftRedo(result.canRedo); setDraftPreviewStale(true);
      scheduleDraftPreview();
    });
  }
  /** Applies a change from the side panel, or keeps it until the running change is written. */
  function commitEdit(operation: PatchRequest["operation"], extra: Partial<PatchRequest> = {}) {
    const targets = operation === "style" && selectedElements.length > 1 ? selectedElements : selected ? [selected] : [];
    if (!targets.length) return;
    const key = operation === "style" ? extra.name! : `${operation}:${extra.name ?? ""}`;
    const edit: PanelEdit = { key, ids: targets.map((item) => item.id), operation, extra };
    setPendingValues((values) => ({ ...values, [key]: extra.value }));
    if (!busy) return runPanelEdit(edit);
    // A newer value replaces a waiting one for the same objects.
    panelEdits.current = [...panelEdits.current.filter((item) => item.key !== key || item.ids.join() !== edit.ids.join()), edit];
  }
  function runPanelEdit({ ids, operation, extra }: PanelEdit) {
    const targets = ids.flatMap((id) => elementById.get(id) ?? []);
    if (targets.length !== ids.length || !targets.length) return setPendingValues({});
    if (operation === "style") styleObjects(targets, [[extra.name!, extra.value as string | number]]);
    else void editElement(targets[0]!, operation, extra);
  }
  function applyStylePreset(preset: string) {
    if (busy) return;
    const targets = selectedIds.length > 1
      ? selectedElements
      : selected
        ? [selected]
        : [];
    const usable = targets.filter((element) => element.operations.includes("style") && element.hash);
    if (usable.length === 0) return;
    const presets: Record<string, Array<[string, string | number]>> = {
      heading: [["fontSize", 28], ["fontWeight", 700], ["lineHeight", 1.2]],
      body: [["fontSize", 16], ["fontWeight", 400], ["lineHeight", 1.5]],
      muted: [["color", "#667085"], ["fontSize", 14]],
      accent: [["color", "#635bff"], ["fontWeight", 600]],
      card: [["background", "#ffffff"], ["borderRadius", 12], ["padding", 16]],
      danger: [["color", "#c62828"]],
    };
    const styles = presets[preset];
    if (!styles) return;
    styleObjects(usable, styles);
  }

  function requestPlacement(group: JsxElement[], request: PlacementRequest): Promise<Placement | null> {
    if (!preview || preview.kind === "next" || previewState !== "ready" || !frame.current) return Promise.resolve(null);
    const token = ++placementToken.current;
    return new Promise((resolve) => {
      const finish = (value: Placement | null) => {
        window.clearTimeout(timer);
        placementReply.current = null;
        resolve(value);
      };
      const timer = window.setTimeout(() => {
        cancelPlacement(token);
        finish(null);
      }, 3000);
      placementReply.current = { token, resolve: finish };
      postToCanvas({ type: "uiux:place", token, items: group.map(canvasItem), ...request });
    });
  }
  /**
   * Moves objects on the canvas first and saves exactly the margins that produced the
   * visible result. Without a canvas the inline margin is the only known position.
   */
  async function placeElements(group: JsxElement[], request: PlacementRequest) {
    const problem = group.some((item) => !item.operations.includes("style"))
      ? "positionLocked"
      : new Set(group.map((item) => item.source.file)).size > 1 ? "groupSameScreen" : null;
    if (problem) {
      cancelPlacement();
      setSelectionWarning(t(problem));
      return [];
    }
    let changes: { element: JsxElement; name: string; value: string }[] = [];
    await act(async () => {
      const placed = await requestPlacement(group, request);
      const measured = placed && !placed.missing ? placed.items : undefined;
      try {
        if (measured) {
          changes = group.flatMap((element, index) => (measured[index]?.changes ?? []).map((change) => ({ element, ...change })));
          if (!changes.length && placed?.blocked) throw new Error(t(request.resize ? "sizeBlocked" : "positionBlocked"));
        } else {
          if (request.align || request.distribute || request.resize) throw new Error(t("selectOnCanvasForAlign"));
          changes = group.flatMap((element) => [
            ...(request.dx ? [{ element, name: "marginLeft", value: `${currentOffset(element, "marginLeft") + request.dx}px` }] : []),
            ...(request.dy ? [{ element, name: "marginTop", value: `${currentOffset(element, "marginTop") + request.dy}px` }] : []),
          ]);
        }
        if (!changes.length) return cancelPlacement(placed?.token);
        const result = await sendStyles(changes);
        const remap = createIdRemap(report?.elements ?? [], result.analysis.elements, result.patch);
        applyReport(result.analysis, result.patch);
        setDraftFiles(result.files);
        recordChange(result.patch, group.length === 1 ? group[0]!.tag : "selection", group.length === 1 ? "style" : "move/align");
        setDraftOpen(true); setDraftCount(result.count); setDraftRedo(result.canRedo);
        if (measured) localPlacement.current = true;
        // A component decides itself whether it uses the position, so render the draft and compare.
        const components = measured ? group.flatMap((element, index) => {
          const id = /^[a-z]/.test(element.tag) ? null : remap(element.id);
          const { left, top, width, height } = measured[index]!;
          return id ? [{ id, left, top, width, height }] : [];
        }) : [];
        placementCheck.current = components.length ? components : null;
        if (!measured || components.length) {
          setDraftPreviewStale(true);
          scheduleDraftPreview();
        }
      } catch (error) {
        changes = [];
        cancelPlacement(placed?.token);
        throw error;
      }
    });
    return changes;
  }
  /** Objects controlled by code stay where they are and do not hold back the rest of the selection. */
  const movedGroup = (element: JsxElement) =>
    isMovable(element) && selectedIds.length > 1 && selectedIds.includes(element.id) ? selectedElements.filter(isMovable) : [element];
  function nudgeElement(
    element: JsxElement,
    direction: string,
    step: number,
  ) {
    if (busy) return;
    const distance = direction === "ArrowUp" || direction === "ArrowLeft" ? -step : step;
    const vertical = direction === "ArrowUp" || direction === "ArrowDown";
    void placeElements(movedGroup(element), vertical ? { dy: distance } : { dx: distance });
  }
  function placeOnCanvas(group: JsxElement[], request: PlacementRequest) {
    // The dropped object stays where it is until the running action ends.
    if (busy) pendingMove.current = { ids: group.map((item) => item.id), request };
    else void placeElements(group, request);
  }
  const moveOnCanvas = (element: JsxElement, dx: number, dy: number) => placeOnCanvas(movedGroup(element), { dx, dy });
  useEffect(() => {
    const move = pendingMove.current;
    if (busy || !move || panelEdits.current.length) return;
    pendingMove.current = null;
    const group = move.ids.flatMap((id) => elementById.get(id) ?? []);
    if (group.length) void placeElements(group, move.request);
    else cancelPlacement();
  }, [busy]);
  function arrangeSelected(action: ArrangeAction) {
    if (busy || !selected) return;
    const group = selectedElements.length > 1 ? selectedElements : [selected];
    const to = group.length < 2 && alignTo === "selection" || alignTo === "section" ? "parent" : alignTo === "page" ? "page" : "selection";
    void placeElements(group, { ...action, to });
  }
  /** Whether a new element can be written right before or after this one. */
  const takesNeighbour = (element: JsxElement) => {
    const container = element.parentId ? elementById.get(element.parentId) : undefined;
    return !element.dynamic && !!container && container.ownerComponent === element.ownerComponent && takesNew(container);
  };
  /** Tells the canvas where source can take new content, so it can show the place before the drop. */
  function sendDropRules() {
    if (!report) return;
    const ids = (elements: JsxElement[]) => elements.map((element) => ({ [sourceVersion(element.hash)]: element.id, ...renderedIds.current.toRendered(element.id) }));
    postToCanvas({
      type: "uiux:drop-rules",
      inside: ids(report.elements.filter((element) => takesNew(singleUsage(element) ?? element) || takesNew(element))),
      beside: ids(report.elements.filter((element) => takesNeighbour(element.parentId ? element : singleUsage(element) ?? element))),
      words: { before: t("dropBefore"), after: t("dropAfter"), inside: t("dropInside"), refused: t("dropRefusedByCode") },
    });
  }
  function editTextOnCanvas(element: JsxElement) {
    if (!element.operations.includes("text") || element.text === null) return setSelectionWarning(t("textHint"));
    if (previewState !== "ready" || mode !== "design") return;
    editedText.current = element.id;
    frame.current?.focus({ preventScroll: true });
    // Line breaks and indentation in source are single spaces on the page.
    postToCanvas({ type: "uiux:text-edit", ...canvasItem(element), value: element.text.replace(/\s*\n\s*/g, " ").trim(), label: t("text") });
  }
  const parentOf = (element: JsxElement) => element.parentId ? elementById.get(element.parentId) : undefined;
  /** An object inside another selected object goes along with it. */
  const outermost = (group: JsxElement[]) => group.filter((element) => {
    for (let parent = parentOf(element); parent; parent = parentOf(parent)) if (group.includes(parent)) return false;
    return true;
  });
  function selectElements(ids: string[]) {
    previewSelections.current.clear();
    setSelectedIds(ids);
    setSelectedId(ids.at(-1) ?? null);
    setSelectionWarning("");
  }
  /** Everything next to the selection. Once that is selected, everything one level up. */
  function selectAll() {
    const file = pageTabs.find((tab) => tab.id === activeTabId)?.file;
    const root = report?.elements.find((element) => element.parentId === null && element.source.file === file);
    let anchor = selected ?? (root?.children[0] ? elementById.get(root.children[0]) : root);
    if (!anchor) return;
    const level = (element: JsxElement) => (parentOf(element)?.children ?? [element.id]).filter((id) => elementById.get(id)?.ownerComponent === element.ownerComponent);
    let ids = level(anchor);
    for (let parent = parentOf(anchor); parent && ids.every((id) => selectedIds.includes(id)); parent = parentOf(anchor)) {
      anchor = parent;
      ids = level(anchor);
    }
    selectElements(ids);
  }
  /** Copies objects next to themselves, or into a container, and selects the copies. */
  async function copyElements(elements: JsxElement[], targetId?: string) {
    const group = outermost(elements);
    if (busy || !group.length) return;
    if (group.some((element) => !element.operations.includes("duplicate"))) return setSelectionWarning(t("copyLocked"));
    if (new Set(group.map((element) => element.source.file)).size > 1) return setSelectionWarning(t("copySameScreen"));
    const items = group.map((element) => {
      const shared = isSharedImplementation(element);
      return { file: element.source.file, elementId: element.id, expectedHash: element.hash, scope: shared ? "shared" : "instance", confirmScope: shared };
    });
    const identity = group.length === 1 ? identitiesOf(group[0]!) : [];
    const duplicateProp = identity.length === 1
      ? { elementId: identity[0]!.elementId, name: identity[0]!.name, value: freeIdentity(identity[0]!) } : undefined;
    await act(async () => {
      const result = await api<{ analysis: AnalysisReport; patch: SourcePatch; count: number; canRedo: boolean; files: string[] }>(
        items.length === 1 ? "draft/edit" : "draft/edit-group",
        items.length === 1 ? { ...items[0], operation: "duplicate", targetId, duplicateProp } : { operation: "duplicate", items, targetId },
      );
      applyReport(result.analysis, result.patch);
      setDraftFiles(result.files);
      recordChange(result.patch, group.length === 1 ? group[0]!.tag : "selection", "duplicate");
      const known = new Set(result.analysis.elements.map((element) => element.id));
      const copies = (result.patch.created ?? []).map(([start]) => `${result.patch.file}:${start}`).filter((id) => known.has(id));
      if (copies.length) selectElements(copies);
      setDraftOpen(true); setDraftCount(result.count); setDraftRedo(result.canRedo); setDraftPreviewStale(true);
      scheduleDraftPreview();
    });
  }
  const copiedElements = copiedIds.flatMap((id) => elementById.get(id) ?? []);
  function pasteCopied() {
    if (!copiedElements.length) return;
    const parents = new Set(outermost(copiedElements).map((element) => element.parentId));
    const holds = (element?: JsxElement | null) => !!element && element.operations.includes("insert") && !copiedIds.includes(element.id);
    // Into the selected container, or into the one around the selected object.
    const target = selected && (holds(selected) ? selected : holds(parentOf(selected)) ? parentOf(selected) : undefined);
    // Back into the same container means next to the original.
    if (!selected || target && parents.size === 1 && parents.has(target.id)) return void copyElements(copiedElements);
    if (!target) return setSelectionWarning(t("pasteNeedsContainer"));
    void copyElements(copiedElements, target.id);
  }
  function zoomTo(percent: number) {
    const before = canvasScale, { x, y } = canvasWheel.current.at ?? { x: 0, y: 0 };
    const area = frame.current?.closest(".canvas-area"), left = frame.current?.getBoundingClientRect().left ?? 0;
    flushSync(() => setZoom(percent));
    const after = percent / 100;
    if (!area || !canvasWheel.current.at) return;
    // The point under the pointer stays there.
    area.scrollLeft += (frame.current?.getBoundingClientRect().left ?? 0) + x * after - (left + x * before);
    postToCanvas({ type: "uiux:scroll-by", top: y * (1 - before / after) });
  }
  const zoomBy = (direction: 1 | -1) => zoomTo(direction > 0
    ? Math.min(MAX_ZOOM, Math.floor(zoomPercent / 10) * 10 + 10) : Math.max(20, Math.ceil(zoomPercent / 10) * 10 - 10));
  canvasWheel.current.zoom = (direction) => { zoomBy(direction); canvasWheel.current.at = null; };
  selectionKeys.current = {
    remove: () => { if (selected) removeSelectedElement(selected); },
    nudge: (key, step) => { if (selected) nudgeElement(selected, key, step); },
    clear: () => { setSelectedId(null); setSelectedIds([]); previewSelections.current.clear(); },
  };
  afterCanvas.current = (run) => {
    if (!preview || preview.kind === "next" || previewState !== "ready" || mode !== "design" || !frame.current) return run();
    const token = ++lastKeyToken.current;
    waitingKeys.current.push({ token, run });
    postToCanvas({ type: "uiux:turn", token });
    // A page that is busy or has stopped must not swallow the key.
    window.setTimeout(() => releaseKeys(token), 300);
  };
  runAction.current = (action) => {
    const group = selectedElements.length > 1 ? selectedElements : selected ? [selected] : [];
    if (action === "undo") requestUndo();
    else if (action === "redo") { if (!busy) void redoDraft(); }
    else if (action === "save") { if (busy) pendingSave.current = true; else if (draftOpen && draftCount > 0) void saveDraft(); }
    else if (action === "selectAll") selectAll();
    else if (action === "copy") {
      if (!group.length) return;
      if (group.some((element) => !element.operations.includes("duplicate"))) return setSelectionWarning(t("copyLocked"));
      setCopiedIds(group.map((element) => element.id));
      flash(t("copiedCount").replace("{count}", String(group.length)));
    }
    else if (action === "paste") pasteCopied();
    else if (action === "duplicate") void copyElements(group);
    // Later in source is drawn later, so on top of what comes before it.
    else if (action === "front" || action === "back") { if (!busy && group.length === 1 && group[0]!.operations.includes("move")) void editElement(group[0]!, "move", { direction: action === "front" ? "down" : "up" }); }
    else if (action === "editText") { if (group.length === 1) editTextOnCanvas(group[0]!); }
    else if (action === "fit") setZoom(0);
    else if (action === "actual") setZoom(100);
  };
  const lockedCount = selectedElements.filter((element) => !isMovable(element)).length;
  const menu = useMemo(() => {
    if (!canvasMenu) return null;
    const group = selectedElements.length > 1 ? selectedElements : selected ? [selected] : [];
    const one = group.length === 1 ? group[0]! : null, run = (action: CanvasAction | "copy" | "paste") => () => runAction.current(action);
    const copies = group.length > 0 && group.every((element) => element.operations.includes("duplicate"));
    const parent = one && parentOf(one);
    const entries: MenuEntry[] = [
      { label: t("menuEditText"), keys: "Ctrl+E", run: run("editText"), disabled: !one?.operations.includes("text"), reason: t("textHint") },
      "-",
      { label: t("menuCopy"), keys: "Ctrl+C", run: run("copy"), disabled: !copies, reason: t("copyLocked") },
      { label: t("menuPaste"), keys: "Ctrl+V", run: run("paste"), disabled: !copiedElements.length || busy },
      { label: t("menuDuplicate"), keys: "Ctrl+D", run: run("duplicate"), disabled: !copies || busy, reason: t("copyLocked") },
      "-",
      { label: t("moveUp"), keys: "Ctrl+[", run: run("back"), disabled: busy || !one?.operations.includes("move") },
      { label: t("moveDown"), keys: "Ctrl+]", run: run("front"), disabled: busy || !one?.operations.includes("move") },
      "-",
      { label: t("selectParent"), run: () => parent && selectElements([parent.id]), disabled: !parent },
      { label: t("menuSelectAll"), keys: "Ctrl+A", run: run("selectAll") },
      { label: t("viewSource"), run: () => setMode("code"), disabled: !one },
      "-",
      { label: t("menuDelete"), keys: "Delete", danger: true, run: () => { if (selected) removeSelectedElement(selected); }, disabled: busy || !group.length || group.some((element) => !element.operations.includes("remove")), reason: t("deleteLocked") },
    ];
    return { ...canvasMenu, entries };
  }, [canvasMenu, selectedId, selectedIds, report?.analyzedAt, busy, language, copiedIds]);
  const canvasPoint = (event: { clientX: number; clientY: number }) => {
    const rect = frame.current?.getBoundingClientRect();
    return rect && { x: (event.clientX - rect.left) / canvasScale, y: (event.clientY - rect.top) / canvasScale };
  };
  /** A ready design canvas picks the container under the pointer; otherwise the selected one is used. */
  const dropsAtPointer = previewState === "ready" && mode === "design" && !(draftOpen && draftPreviewStale);
  function dropPaletteOnCanvas(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDraggingPalette(false);
    if (dropsAtPointer) {
      postToCanvas({ type: "uiux:drop-at", ...canvasPoint(event), tag: event.dataTransfer.getData("uiux/tag"), componentId: event.dataTransfer.getData("uiux/component") });
      return;
    }
    const target = selected;
    if (!takesNew(target)) {
      if (previewState === "error") setError(t("previewFailedDrop"));
      else setSelectionWarning(t("simpleDropError"));
      return;
    }
    const componentId = event.dataTransfer.getData("uiux/component");
    const tag = event.dataTransfer.getData("uiux/tag");
    const component = report?.components.find(
      (candidate) => candidate.id === componentId,
    );
    if (component) stageDroppedComponent(target, component);
    else if (tag) stageDroppedElement(target, tag);
    else setError(t("simpleDropError"));
  }
  function startPaletteDrag(event: DragEvent<HTMLElement>, type: "uiux/tag" | "uiux/component", value: string) {
    setDraggingPalette(true);
    sendDropRules();
    event.dataTransfer.setData(type, value);
    event.dataTransfer.setData("text/plain", JSON.stringify({ kind: type === "uiux/tag" ? "tag" : "component", value }));
    event.dataTransfer.effectAllowed = "copy";
  }
  function addToSelection(add: (target: JsxElement) => void) {
    if (takesNew(selected)) add(selected);
    else if (previewState === "error") setError(t("previewFailedDrop"));
    else setSelectionWarning(t("simpleDropError"));
  }
  const openDesignTab = (component: AnalysisReport["components"][number]) => {
    if (!component.exported) {
      flash(t("privateDesignComponent"));
      return;
    }
    if (!preview) {
      flash(t("startPreviewForDesign"));
      return;
    }
    const existing = pageTabs.find((tab) => tab.kind === "design" && tab.componentId === component.id);
    if (existing) {
      switchTab(existing.id);
      return;
    }
    if (pageTabs.length >= 3) {
      const clean = pageTabs.find((tab) => !tabDirty(tab) && tab.id !== activeTabId);
      if (!clean) {
        setError(language === "id" ? "Maksimal 3 tab. Tutup salah satu tab dulu." : "Maximum 3 tabs. Close one tab first.");
        return;
      }
      setPageTabs((tabs) => tabs.filter((tab) => tab.id !== clean.id));
      flash(t("tabReplaced").replace("{name}", clean.name));
    }
    const tab: PageTab = {
      id: `design:${component.id}`,
      path: "/",
      name: component.name,
      file: component.source.file,
      selectedId: elementsByOwner.get(component.id)?.[0]?.id ?? null,
      selectedIds: [],
      inspectorTab: "design",
      zoom: 0,
      kind: "design",
      componentId: component.id,
    };
    setPageTabs((tabs) => [...tabs.filter((candidate) => candidate.id !== tab.id), tab]);
    void activateTab(tab);
  };
  const renderElementNode = (element: JsxElement, depth: number): ReactNode => {
    const key = `element:${element.id}`;
    const children = element.children
      .map((id) => elementById.get(id))
      .filter((child): child is JsxElement => !!child);
    const expanded = expandedNodes.has(key);
    return (
      <div key={key}>
        <button
          role="treeitem"
          data-tree-key={key}
          aria-level={depth + 1}
          aria-expanded={children.length ? expanded : undefined}
          aria-selected={selectedIds.includes(element.id)}
          className={`explorer-row ${selectedIds.includes(element.id) ? "selected" : ""}`}
          style={{ paddingLeft: 8 + depth * 14 }}
          title={`${element.tag} · ${element.source.file}:${element.source.line}`}
          onClick={(event) => {
            if (children.length && (event.target as HTMLElement).closest(".explorer-chevron")) return toggleExpanded(key);
            setSelectionWarning("");
            if (event.ctrlKey || event.metaKey || event.shiftKey) {
              const next = selectedIds.includes(element.id)
                ? selectedIds.filter((id) => id !== element.id)
                : [...selectedIds, element.id];
              setSelectedIds(next);
              setSelectedId(
                next.includes(element.id)
                  ? element.id
                  : next.at(-1) ?? null,
              );
              return;
            }
            setSelectedIds([element.id]);
            setSelectedId(element.id);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            if (isSelectionClick(event)) return;
            if (!selectedIds.includes(element.id)) selectElements([element.id]);
            const row = event.currentTarget.getBoundingClientRect();
            setCanvasMenu({ x: event.clientX || row.left + 24, y: event.clientY || row.bottom });
          }}
          onDragOver={(event) => {
            if (takesNew(element)) event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            const tag = event.dataTransfer.getData("uiux/tag");
            const componentId = event.dataTransfer.getData("uiux/component");
            const component = report?.components.find(
              (candidate) => candidate.id === componentId,
            );
            if (component) stageDroppedComponent(element, component);
            else if (tag) stageDroppedElement(element, tag);
          }}
        >
          <span className="explorer-chevron">
            {children.length > 0 && <span className="ui-caret" />}
          </span>
          <Icon name={element.componentId ? "layers" : elementIcon(element.tag)} size={15} />
          <span className="explorer-name">{element.tag}</span>
          {element.text?.trim() && (
            <small className="explorer-detail">
              {element.text.trim().slice(0, 40)}
            </small>
          )}
          {!isEditable(element) && <span className="ui-tree-flags"><Icon name="lock" size={14} /></span>}
        </button>
        {expanded &&
          children.map((child) => renderElementNode(child, depth + 1))}
      </div>
    );
  };
  const isRoot = (element: JsxElement) => {
    const parent = element.parentId ? elementById.get(element.parentId) : null;
    return !parent || parent.ownerComponent !== element.ownerComponent;
  };
  const renderComponentLayers = (component: AnalysisReport["components"][number]): ReactNode => {
    const key = componentKey(component);
    const roots = (elementsByOwner.get(component.id) || []).filter(isRoot);
    const expanded = expandedNodes.has(key);
    return (
      <div key={key}>
        <button
          role="treeitem"
          data-tree-key={key}
          aria-level={1}
          aria-expanded={roots.length ? expanded : undefined}
          className="explorer-row component-row"
          onClick={() => toggleExpanded(key)}
        >
          <span className="explorer-chevron">{roots.length > 0 && <span className="ui-caret" />}</span>
          <Icon name="layers" size={15} />
          <span className="explorer-name">{component.name}</span>
        </button>
        {expanded && roots.map((element) => renderElementNode(element, 1))}
      </div>
    );
  };
  const renderFileNode = (
    entry: ProjectTreeEntry,
    depth: number,
  ): ReactNode => {
    const key = `file:${entry.path}`;
    const components = componentsByFile.get(entry.path) || [];
    const expanded = expandedNodes.has(key);
    return (
      <div key={key}>
        <button
          role="treeitem"
          data-tree-key={key}
          aria-level={depth + 1}
          aria-expanded={components.length ? expanded : undefined}
          className="explorer-row file-row"
          style={{ paddingLeft: 8 + depth * 14 }}
          disabled={!entry.browsable}
          onClick={() => {
            if (components.length) toggleExpanded(key);
            else openSourceFile(entry.path);
          }}
          title={entry.path}
        >
          <span className="explorer-chevron">
            {components.length > 0 && <span className="ui-caret" />}
          </span>
          <Icon name="file" size={15} />
          <span className="explorer-name">{entry.name}</span>
          {components.length > 0 && (
            <small className="explorer-detail">{components.length}</small>
          )}
        </button>
        {expanded &&
          components.map((component) => (
            <button
              key={component.id}
              role="treeitem"
              data-tree-key={componentKey(component)}
              aria-level={depth + 2}
              className="explorer-row component-row"
              style={{ paddingLeft: 8 + (depth + 1) * 14 }}
              onClick={() => openLayers(component)}
            >
              <span className="explorer-chevron" />
              <Icon name="layers" size={15} />
              <span className="explorer-name">{component.name}</span>
            </button>
          ))}
      </div>
    );
  };
  const renderDirectoryNode = (
    entry: ProjectTreeEntry,
    depth: number,
  ): ReactNode => {
    const key = `dir:${entry.path}`;
    const expanded = expandedNodes.has(key);
    const children = treeChildren[entry.path];
    return (
      <div key={key}>
        <button
          role="treeitem"
          data-tree-key={key}
          aria-level={depth + 1}
          aria-expanded={expanded}
          className="explorer-row directory-row"
          style={{ paddingLeft: 8 + depth * 14 }}
          onClick={() => toggleDirectory(entry.path)}
          title={entry.path}
        >
          <span className="explorer-chevron"><span className="ui-caret" /></span>
          <Icon name="folder" size={15} />
          <span className="explorer-name">{entry.name}</span>
        </button>
        {expanded && treeLoading.has(entry.path) && (
          <p
            className="explorer-message"
            style={{ paddingLeft: 26 + depth * 14 }}
          >
            {t("loadingProject")}
          </p>
        )}
        {expanded &&
          children?.map((child) =>
            child.kind === "directory"
              ? renderDirectoryNode(child, depth + 1)
              : renderFileNode(child, depth + 1),
          )}
        {expanded && treeTruncated.has(entry.path) && (
          <p
            className="explorer-message"
            style={{ paddingLeft: 26 + depth * 14 }}
          >
            {t("treeLimited")}
          </p>
        )}
      </div>
    );
  };
  const treeKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const item = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="treeitem"]');
    if (!item) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="treeitem"]:not(:disabled)'));
    const index = items.indexOf(item);
    const key = item.dataset.treeKey;
    const expanded = item.getAttribute("aria-expanded");
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : Math.max(0, Math.min(items.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
      items[next]?.focus();
    } else if (event.key === "ArrowRight" && expanded === "true") {
      event.preventDefault();
      if (Number(items[index + 1]?.ariaLevel) > Number(item.ariaLevel)) items[index + 1]?.focus();
    } else if ((event.key === "ArrowRight" && expanded === "false") || (event.key === "ArrowLeft" && expanded === "true")) {
      event.preventDefault();
      if (key?.startsWith("dir:") && key !== "dir:") toggleDirectory(key.slice(4));
      else if (key) toggleExpanded(key);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      items.slice(0, index).reverse().find((other) => Number(other.ariaLevel) < Number(item.ariaLevel))?.focus();
    }
    // The canvas must not move its selection while the tree has the arrow keys.
    if (event.key.startsWith("Arrow")) event.stopPropagation();
  };
  const layerQuery = layerSearch.trim().toLowerCase();
  const layerElements = allElements.filter((element) => element.source.file === shownLayerFile);
  const layerMatches = layerQuery ? layerElements.filter((element) => `${element.tag} ${element.text ?? ""}`.toLowerCase().includes(layerQuery)).slice(0, 150) : [];
  const layerTree = (
    <div className="layer-tree" ref={layerList} role="tree" aria-label={t("tabLayers")} aria-multiselectable="true" onKeyDown={treeKeys}>
      {layerQuery
        ? layerMatches.map((element) => renderElementNode(element, 0))
        : <>
          {(componentsByFile.get(shownLayerFile) ?? []).filter((component) => elementsByOwner.has(component.id)).map(renderComponentLayers)}
          {layerElements.filter((element) => !element.ownerComponent && isRoot(element)).map((element) => renderElementNode(element, 0))}
        </>}
      {!(layerQuery ? layerMatches : layerElements).length && <p className="ui-hint panel-note">{t(layerQuery ? "noResults" : "noLayers")}</p>}
    </div>
  );
  const sourceExplorer = (
    <div className="source-explorer" role="tree" aria-label={t("sourceTree")} onKeyDown={treeKeys}>
      {normalizedSearch ? (
        searchedFiles.length ? (
          searchedFiles.map((file) =>
            renderFileNode(
              {
                name: file.file.split("/").pop() || file.file,
                path: file.file,
                kind: "file",
                browsable: true,
              },
              0,
            ),
          )
        ) : (
          <p className="empty-copy">{t("noResults")}</p>
        )
      ) : (
        <>
          <button
            role="treeitem"
            aria-level={1}
            aria-expanded={expandedNodes.has("dir:")}
            data-tree-key="dir:"
            className="explorer-row project-root-row"
            onClick={() => toggleExpanded("dir:")}
          >
            <span className="explorer-chevron">
              <span className="ui-caret" />
            </span>
            <Icon name="folder" size={15} />
            <span className="explorer-name">{report?.name}</span>
          </button>
          {expandedNodes.has("dir:") && treeLoading.has("") && (
            <p className="explorer-message">{t("loadingProject")}</p>
          )}
          {expandedNodes.has("dir:") &&
            treeChildren[""]?.map((entry) =>
              entry.kind === "directory"
                ? renderDirectoryNode(entry, 1)
                : renderFileNode(entry, 1),
            )}
          {expandedNodes.has("dir:") && treeTruncated.has("") && (
            <p className="explorer-message">{t("treeLimited")}</p>
          )}
        </>
      )}
    </div>
  );
  const guideSteps = [
    {
      title: t("guideIntroTitle"),
      body: t("guideIntroBody"),
      icon: "home",
      action: "start",
      bullets: [],
    },
    {
      title: t("guideNavTitle"),
      body: t("guideNavBody"),
      icon: "layers",
      action: "pages",
      bullets: [t("guideNavPages"), t("guideNavComponents")],
    },
    {
      title: t("guideSetupTitle"),
      body: t("guideSetupBody"),
      icon: "code",
      action: "start",
      bullets: [
        t("guideSetupInstall"),
        t("guideSetupLocal"),
        t("guideSetupStop"),
      ],
    },
    {
      title: t("guideTreeTitle"),
      body: t("guideTreeBody"),
      icon: "folder",
      action: "tree",
      bullets: [t("guideTreeBullet")],
    },
    {
      title: t("guideAnalysisTitle"),
      body: t("guideAnalysisBody"),
      icon: "search",
      action: "analysis",
      bullets: [
        t("guideAnalysisEvidence"),
        t("guideAnalysisRuntime"),
        t("guideAnalysisNext"),
      ],
    },
    {
      title: t("guidePreviewTitle"),
      body: t("guidePreviewBody"),
      icon: "desktop",
      action: "preview",
      bullets: [t("guidePreviewBullet")],
    },
    {
      title: t("guideSelectTitle"),
      body: t("guideSelectBody"),
      icon: "check",
      action: "preview",
      bullets: [
        t("guideSelectVisual"),
        t("guideSelectMultiple"),
        t("guideSelectModes"),
      ],
    },
    {
      title: t("guideDragTitle"),
      body: t("guideDragBody"),
      icon: "layers",
      action: "components",
      bullets: [
        t("guideDragProject"),
        t("guideDragPrimitive"),
        t("guideDragKeyboard"),
      ],
    },
    {
      title: t("guidePropsTitle"),
      body: t("guidePropsBody"),
      icon: "code",
      action: "props",
      bullets: [t("guidePropsTypes"), t("guidePropsControlled")],
    },
    {
      title: t("guideStatusTitle"),
      body: t("guideStatusBody"),
      icon: "lock",
      action: "props",
      bullets: [
        t("guideStatusEditable"),
        t("guideStatusLimited"),
        t("guideStatusReadOnly"),
        t("guideStatusUnresolved"),
      ],
    },
    {
      title: t("guideEventsTitle"),
      body: t("guideEventsBody"),
      icon: "arrow",
      action: "events",
      bullets: [t("guideEventsSafe")],
    },
    {
      title: t("guideCopyTitle"),
      body: t("guideCopyBody"),
      icon: "copy",
      action: "duplicate",
      bullets: [t("guideCopyIdentity")],
    },
    {
      title: t("guideStructureTitle"),
      body: t("guideStructureBody"),
      icon: "board",
      action: "layout",
      bullets: [
        t("guideStructureStyle"),
        t("guideStructureMulti"),
        t("guideStructureInspect"),
      ],
    },
    {
      title: t("guideDirectTitle"),
      body: t("guideDirectBody"),
      icon: "check",
      action: "direct",
      bullets: [t("guideDirectUndo"), t("guideDirectLocked")],
    },
    {
      title: t("shortcuts"),
      body: t("guideShortcutsBody"),
      icon: "settings",
      action: "direct",
      bullets: [],
      shortcuts: true,
    },
    {
      title: t("guideSafetyTitle"),
      body: t("guideSafetyBody"),
      icon: "lock",
      action: "direct",
      bullets: [
        t("guideSafetyUtf8"),
        t("guideSafetyPreview"),
        t("guideSafetyTroubleshoot"),
      ],
    },
    {
      title: t("guideReviewTitle"),
      body: t("guideReviewBody"),
      icon: "check",
      action: "review",
      bullets: [],
    },
  ];
  function renderWarnings(warnings: string[]) {
    const encoding = warnings.filter((warning) => warning.endsWith(": source is not valid UTF-8; excluded from analysis and editing."));
    const others = warnings.filter((warning) => !encoding.includes(warning));
    return <>
      {others.map((warning, index) => <p key={index}><span>△</span>{evidence(warning)}</p>)}
      {encoding.length > 0 && <details><summary>△ {t("encodingWarnings")} ({encoding.length})</summary>{encoding.map((warning, index) => <p key={index}>{evidence(warning)}</p>)}</details>}
    </>;
  }
  function renderAnalysis(compact = false) {
    if (!report) return null;
    return (
      <div
        className={compact ? "analysis-content compact" : "analysis-content"}
      >
        <div className="analysis-stats">
          <div>
            <strong>{report.coverage.elementsEditable}</strong>
            <span>
              <i className="dot green" />
              {t("editable")}
            </span>
          </div>
          <div>
            <strong>{report.coverage.elementsLimited}</strong>
            <span>
              <i className="dot amber" />
              {t("limited")}
            </span>
          </div>
          <div>
            <strong>{report.coverage.elementsReadOnly}</strong>
            <span>
              <i className="dot gray" />
              {t("readOnly")}
            </span>
          </div>
          <div>
            <strong>{report.components.length}</strong>
            <span>{t("components")}</span>
          </div>
        </div>
        <div className="analysis-columns">
          <div>
            <h3>{t("detected")}</h3>
            <dl className="detail-list">
              <div>
                <dt>{t("framework")}</dt>
                <dd>
                  {report.detected.framework}
                  <Badge>{report.detected.router}</Badge>
                </dd>
              </div>
              <div>
                <dt>TypeScript</dt>
                <dd>{report.detected.typescript ? "✓" : "—"}</dd>
              </div>
              <div>
                <dt>{t("styling")}</dt>
                <dd>{report.detected.styling.join(", ") || t("none")}</dd>
              </div>
              <div>
                <dt>{t("libraries")}</dt>
                <dd>
                  {report.detected.componentLibraries.join(", ") || t("none")}
                </dd>
              </div>
              <div>
                <dt>Git</dt>
                <dd>
                  {report.git.available
                    ? `${report.git.branch || ""} ${report.git.dirty ? "· modified" : "· clean"}`
                    : t("unavailable")}
                </dd>
              </div>
            </dl>
          </div>
          <div>
            <h3>{t("coverage")}</h3>
            <p className="coverage-text">
              <strong>{report.coverage.filesInspected}</strong> {t("scanned")}{" "}
              <span>
                · {report.coverage.filesSkipped} {t("skipped")}
              </span>
            </p>
            <div className="coverage-bar">
              <span
                style={{
                  width:
                    report.coverage.filesInspected +
                    report.coverage.filesSkipped
                      ? `${(report.coverage.filesInspected / (report.coverage.filesInspected + report.coverage.filesSkipped)) * 100}%`
                      : "0%",
                }}
              />
            </div>
            <p className="small muted">
              {report.coverage.reasons.filter((reason) => !report.warnings.includes(reason) || !reason.endsWith(": source is not valid UTF-8; excluded from analysis and editing.")).map(evidence).join(" · ")}
            </p>
            <h3>{t("build")}</h3>
            <p className="small">{evidence(report.readiness.reason)}</p>
            <p className="small muted">{t("projectTrust")}</p>
          </div>
        </div>
        <div className="analysis-warnings">
          <h3>
            {t("warnings")} <Badge>{report.warnings.length}</Badge>
          </h3>
          {report.warnings.length ? (
            renderWarnings(report.warnings)
          ) : (
            <p className="muted">{t("noWarnings")}</p>
          )}
        </div>
        {!compact && (
          <div className="analysis-routes">
            <h3>{t("routes")}</h3>
            {report.routes.map((route) => (
              <div className="route-row" key={route.file}>
                <code>{route.path}</code>
                <span>{route.file}</span>
                <Badge>{route.previewState}</Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  function renderDiff() {
    return patch ? (
      <div className="diff-content">
        <div className="diff-summary">
          <Badge tone="accent">{t("writesToSource")}</Badge>
          <span>{patch.file}</span>
          <Badge>{patch.scope}</Badge>
        </div>
        <dl className="detail-list impact-details">
          <div>
            <dt>{t("requestedScope")}</dt>
            <dd>
              {t(
                patch.scope === "instance"
                  ? "instance"
                  : patch.scope === "shared"
                    ? "shared"
                    : "token",
              )}
            </dd>
          </div>
          <div>
            <dt>{t("actualFiles")}</dt>
            <dd>{patch.impact.files.join(", ")}</dd>
          </div>
          {patch.impact.usageFiles.length > 0 && (
            <div>
              <dt>{t("usageFiles")}</dt>
              <dd>{patch.impact.usageFiles.join(", ")}</dd>
            </div>
          )}
          <div>
            <dt>{t("impact")}</dt>
            <dd>
              {patch.impact.knownUsages} {t("knownUsages")} ·{" "}
              {patch.impact.warning}
            </dd>
          </div>
        </dl>
        {patch.warnings.map((warning, index) => (
          <p className="notice" key={index}>
            {warning}
          </p>
        ))}
        <p className="small muted">{t("validationHint")}</p>
        <pre className="diff-code">
          {patch.diff.split("\n").map((line, index) => (
            <span
              key={index}
              className={
                line.startsWith("+") && !line.startsWith("+++")
                  ? "addition"
                  : line.startsWith("-") && !line.startsWith("---")
                    ? "deletion"
                    : line.startsWith("@@")
                      ? "diff-hunk"
                      : ""
              }
            >
              {line || " "}
              {"\n"}
            </span>
          ))}
        </pre>
      </div>
    ) : (
      <div className="panel-empty">
        <Icon name="code" size={26} />
        <strong>{t("noChanges")}</strong>
        <p>{t("noChangesHint")}</p>
      </div>
    );
  }
  const many = selectedElements.length > 1;
  const inspected = many ? selectedElements : selected ? [selected] : [];
  const canStyle = canEdit && inspected.every((element) => element.operations.includes("style"));
  const canDelete = inspected.every((element) => element.operations.includes("remove"));
  const canText = canEdit && !!selected?.operations.includes("text");
  const colorTargets: ColorTarget[] = inspected.length ? (["text", "fill", "border"] as const).map((id) => {
    const { value, locked } = sharedStyle(inspected, pendingValues, COLOR_STYLES[id]);
    return { id, value, disabled: !canStyle || locked };
  }) : [];
  const [colorTarget, setColorTarget] = useColorTarget(colorTargets);
  const applyColor = (value: string) => { if (colorTarget && !colorTarget.disabled) commitEdit("style", { name: COLOR_STYLES[colorTarget.id], value }); };
  const opacityStyle = inspected.length ? sharedStyle(inspected, pendingValues, "opacity") : { value: undefined, locked: true };
  const opacity = opacityStyle.value === undefined || opacityStyle.value === null || Number.isFinite(Number(opacityStyle.value)) ? opacityStyle.value : null;
  function renderDesign(element: JsxElement) {
    return <>
      <DesignControls
        elements={inspected}
        pending={pendingValues}
        resolve={(value) => cssHex(resolveColor(value))}
        disabled={!canStyle}
        busy={busy}
        tr={t}
        onStyle={(name, value) => commitEdit("style", { name, value })}
        onPreset={applyStylePreset}
        place={canvasPlace.key === selectedIds.join("|") ? canvasPlace.place : ""}
        onStyles={(styles) => { if (!busy && styles.length && inspected.length) styleObjects(inspected, styles); }}
        onNudge={(direction) => nudgeElement(element, direction, 1)}
        alignTo={alignTo}
        onAlignTo={setAlignTo}
        onArrange={arrangeSelected}
        onInvalid={(value) => setSelectionWarning(t("invalidCss").replace("{value}", value))}
        content={!many && (canText || !!element.text?.trim()) && <Section id="content" title={t("text")}>
          <TextField multiline accessibleName={t("text")} disabled={!canText}
            value={"text:" in pendingValues ? String(pendingValues["text:"]) : element.text ?? ""}
            onCommit={(value) => commitEdit("text", { value })} />
          <p className="ui-hint">{t(canText ? "textKeys" : "textHint")}</p>
        </Section>}
      />
      {!many && <Section id="react-structure" title={t("structure")} open={false}>
        <div className="ui-actions">
          <button type="button" className="ui-button" disabled={busy || !element.operations.includes("move")} onClick={() => void stage("move", { direction: "up" })}><Icon name="forward" size={15} />{t("moveUp")}</button>
          <button type="button" className="ui-button" disabled={busy || !element.operations.includes("move")} onClick={() => void stage("move", { direction: "down" })}><Icon name="backward" size={15} />{t("moveDown")}</button>
        </div>
        <h4 className="ui-subhead">{t("duplicateComponent")}</h4>
        {duplicateCandidates.length > 0 && <>
          <PropertyRow label={t("identityProperty")}>
            <select value={duplicateIdentity} onChange={(event) => {
              setDuplicateIdentity(event.target.value);
              const candidate = duplicateCandidates.find((item) => item.key === event.target.value);
              if (candidate) setDuplicateValue(typeof candidate.value === "number" ? String(candidate.value + 1) : `${candidate.value}Copy`);
            }}>
              {duplicateCandidates.map((candidate) => <option key={candidate.key} value={candidate.key}>{candidate.tag}.{candidate.name} = {String(candidate.value)}</option>)}
            </select>
          </PropertyRow>
          <PropertyRow label={t("newIdentityValue")}><input value={duplicateValue} onChange={(event) => setDuplicateValue(event.target.value)} /></PropertyRow>
        </>}
        <div className="ui-actions">
          <button type="button" className="ui-button"
            disabled={busy || (duplicateCandidates.length ? !selectedDuplicate || !duplicateValue : !element.operations.includes("duplicate"))}
            onClick={() => void stage("duplicate", selectedDuplicate ? { duplicateProp: {
              elementId: selectedDuplicate.elementId,
              name: selectedDuplicate.name,
              value: typeof selectedDuplicate.value === "number" ? Number(duplicateValue) : duplicateValue,
            } } : {})}><Icon name="duplicate" size={15} />{t("duplicateNow")}</button>
          {!duplicateCandidates.length && <button type="button" className="ui-button" disabled={busy || !element.operations.includes("duplicate")}
            onClick={() => { setCopiedIds([element.id]); flash(t("copiedSelectDestination")); }}>{t("copyToAnotherArea")}</button>}
          {copiedElements.length > 0 && !copiedIds.includes(element.id) && <button type="button" className="ui-button" disabled={busy || !element.operations.includes("insert")}
            onClick={() => void copyElements(copiedElements, element.id)}>{t("pasteCopiedInside")}</button>}
        </div>
      </Section>}
    </>;
  }
  function renderProps(element: JsxElement) {
    const editor = { element, definition: selectedDefinition, analyzedAt: report!.analyzedAt, canEdit, busy, tr: t };
    return <>
      {selectedDefinition?.props.some((prop) => prop.name === "value") && !element.props.some((prop) => prop.name === "value") && <p className="ui-hint panel-note" role="status">{t("unboundComponentData")}</p>}
      <PropsEditor {...editor} pending={pendingValues} evidence={evidence} request={propRequest} onRequestDone={() => setPropRequest(null)} onEdit={commitEdit} onPicture={() => setPicturePlace({ element, position: null })} />
      <EventEditor {...editor} callables={ownerDefinition?.callables ?? []} onEdit={(operation, extra) => void stage(operation, extra)} />
      <Section id="advanced" title={t("advanced")} open={false}>
        <PropertyRow label={t("cssProperty")}><input list="style-keys" value={styleName} placeholder={t("stylePlaceholder")} disabled={!canStyle} onChange={(event) => setStyleName(event.target.value)} /></PropertyRow>
        <datalist id="style-keys">{[...STYLE_KEYS].map((name) => <option key={name} value={name} />)}</datalist>
        <PropertyRow label={t("cssValue")}><input value={styleValue} placeholder={t("valuePlaceholder")} disabled={!canStyle} onChange={(event) => setStyleValue(event.target.value)} /></PropertyRow>
        <button type="button" className="ui-button" disabled={busy || !canStyle || !STYLE_KEYS.has(styleName.trim()) || !styleValue.trim()}
          onClick={() => void stage("style", { name: styleName.trim(), value: styleValue })}>{t("stage")}</button>
        {styleName.trim() && !STYLE_KEYS.has(styleName.trim()) && <p className="ui-hint" role="status">{t("unsupportedStyleName")}</p>}
      </Section>
    </>;
  }
  function renderInfo(element: JsxElement) {
    const named = element.props.filter((prop) => prop.name.startsWith("aria-") || ["role", "alt", "title", "tabIndex"].includes(prop.name));
    return <>
      <Section id="react-source" title={t("source")}>
        <dl className="ui-facts">
          <div><dt>{t("editStatus")}</dt><dd>{stateLabel(element.editability)}</dd></div>
          <div><dt>{t("ownerComponent")}</dt><dd>{element.ownerComponent ? ownerDefinition?.name ?? element.ownerComponent : "–"}</dd></div>
          <div><dt>{t("knownUsages")}</dt><dd>{element.references.knownCount}</dd></div>
        </dl>
        <p className="ui-hint">{stateDescription(element.editability)}</p>
        <p className="ui-hint">{t("directSourceHint")}</p>
      </Section>
      <Section id="react-origin" title={t("styleOrigin")}>
        {!element.styleOrigins.length && <p className="ui-hint">{t("noStyle")}</p>}
        {element.styleOrigins.map((origin, index) => <div className="origin-row" key={index}>
          <div><code>{origin.property}</code><Badge>{origin.origin}</Badge></div>
          <span>{origin.value}</span>
          <small>{origin.source.file}:{origin.source.line} · {origin.confidence} · {origin.scope}</small>
        </div>)}
      </Section>
      {report && <CssTokenEditor key={report.projectRoot} report={report} disabled={busy || draftOpen || !!patch} tr={t}
        onReview={(request) => void act(async () => {
          setPatch(await api<SourcePatch>("patch/token", request));
          setModal("review");
        })} />}
      <Section id="react-behavior" title={t("behavior")}>
        {element.behavior.length > 0 && <div className="ui-actions">{element.behavior.map((value) => <Badge key={value}>{value}</Badge>)}</div>}
        <p className="ui-hint">{t("noData")}</p>
      </Section>
      <Section id="react-a11y" title={t("a11y")}>
        {named.map((prop) => <div className="prop-row" key={prop.name}><code>{prop.name}</code><span>{String(prop.value || prop.expression)}</span></div>)}
        {!element.props.some((prop) => prop.name === "aria-label") && <button type="button" className="ui-button" disabled={!canEdit}
          onClick={() => { setInspectorTab("props"); setPropRequest("aria-label"); }}>{t("addAriaLabel")}</button>}
      </Section>
    </>;
  }
  function renderInspector() {
    return (
      <aside className="ui-panel right inspector-panel">
        <PanelTabs label={t("inspector")} value={inspectorTab} onChange={setInspectorTab}
          tabs={[{ id: "design", label: t("style"), icon: "pencil" }, { id: "props", label: t("propsAndEvents"), icon: "code" }, { id: "info", label: t("info"), icon: "help" }]} />
        {!selected
          ? <p className="ui-hint panel-note">{t("selectHint")}</p>
          : <div className="ui-panel-body" role="tabpanel" aria-label={t(inspectorTab === "props" ? "propsAndEvents" : inspectorTab === "info" ? "info" : "style")}>
            <div className="ui-object-head">
              <Icon name={many ? "layers" : selected.componentId ? "layers" : elementIcon(selected.tag)} size={16} />
              <span className="ui-object-name" title={selected.tag}>{many ? `${selectedElements.length} ${t("selectedCount")}` : selected.tag}</span>
              <div className="ui-buttons">
                <IconButton icon="code" label={t("viewSource")} onClick={() => setMode("code")} />
                <IconButton icon="trash" label={t(many ? "deleteSelectedMany" : "deleteSelected")} title={canDelete ? `${t(many ? "deleteSelectedMany" : "deleteSelected")} (Delete)` : t("deleteLocked")}
                  disabled={busy || !canDelete} onClick={() => removeSelectedElement(selected)} />
              </div>
              {!many && <span className="source-location" title={`${selected.source.file}:${selected.source.line}`}>{selected.source.file}:{selected.source.line}</span>}
              {(!canEdit || selected.conditional) && <div className="edit-status" role="status">
                {!canEdit && <strong><Icon name="lock" size={14} />{t("locked")}</strong>}
                {selected.reasons.slice(0, canEdit ? 1 : undefined).map((reason, index) => <p key={index}>{evidence(reason)}</p>)}
              </div>}
            </div>
            {inspectorTab === "design" ? renderDesign(selected) : inspectorTab === "props" ? renderProps(selected) : renderInfo(selected)}
          </div>}
        {inspectorTab === "design" && <PaletteDock word={t} palettes={colorPalettes({
          word: t, targets: colorTargets, target: colorTarget, onTarget: setColorTarget, onColor: applyColor,
          swatches, swatchHint: t("swatchToken"), resolve: resolveColor,
          opacity: { value: opacity === null ? null : Number(opacity ?? 1), disabled: !canStyle || opacityStyle.locked, onChange: (value) => commitEdit("style", { name: "opacity", value }) },
        })} />}
      </aside>
    );
  }
  if (screen === "studio" && report && preview?.kind === "next") {
    return <NextRuntimeView key={preview.url} origin={preview.url} projectRoot={report.projectRoot} routes={report.routes} basePath={report.detected.nextBasePath} tr={t} busy={busy} error={error}
      onStop={() => void act(async () => {
        await api("preview/stop", {});
        setPreview(null);
        setPreviewState("stopped");
        setScreen("analysis");
      })} />;
  }
  return (
    <div
      className={`app ${screen === "studio" ? "workspace-app" : ""} ${screen === "report" ? "report-app" : ""}`}
    >
      {screen !== "studio" && screen !== "report" && commonHeader}
      {screen === "report" && (
        <Suspense fallback={<div className="rs-loading">{t("loadingHint")}</div>}>
          <ReportStudio
            token={session?.token ?? ""}
            language={language}
            context={reportReturn === "studio" ? "project" : "home"}
            onExit={() => {
              setScreen(reportReturn);
              requestAnimationFrame(() => reportLauncher.current?.focus());
            }}
          />
        </Suspense>
      )}
      {screen === "home" && (
        <main className="home-page">
          <div className="home-intro">
            <div className="eyebrow">
              <span className="small-square" />
              {t("offline")} <span className="eyebrow-separator">/</span> React
              development
            </div>
            <h1>{t("tagline")}</h1>
            <p>{t("intro")}</p>
          </div>
          <button className="guide-front-card" onClick={openGuide}>
            <span className="guide-front-icon">
              <Icon name="help" size={24} />
            </span>
            <span className="guide-front-copy">
              <small>{t("guideFrontEyebrow")}</small>
              <strong>{t("guideFrontTitle")}</strong>
              <span>{t("guideFrontBody")}</span>
              <span className="guide-front-topics">
                <i>{t("guideFrontAnalyze")}</i>
                <i>{t("guideFrontDrag")}</i>
                <i>{t("guideFrontEvents")}</i>
                <i>{t("guideFrontSafety")}</i>
              </span>
            </span>
            <span className="guide-front-action">
              {t("readGuide")}
              <Icon name="arrow" size={16} />
            </span>
          </button>
          <div className="home-actions">
            <button
              className="action-card primary-card"
              onClick={() => {
                setScreen("wizard");
                setWizardStep(0);
              }}
            >
              <span className="action-icon">
                <Icon name="plus" size={24} />
              </span>
              <h2>{t("newProject")}</h2>
              <p>{t("newDescription")}</p>
              <span className="card-bottom">
                React + TypeScript <Icon name="arrow" />
              </span>
            </button>
            <button className="action-card" onClick={() => setScreen("open")}>
              <span className="action-icon">
                <Icon name="folder" size={24} />
              </span>
              <h2>{t("openProject")}</h2>
              <p>{t("openDescription")}</p>
              <span className="card-bottom">
                {t("staticInspection")} <Icon name="arrow" />
              </span>
            </button>
            <button
              className="action-card"
              ref={reportLauncher}
              onClick={() => {
                setReportReturn("home");
                setScreen("report");
              }}
            >
              <span className="action-icon">
                <Icon name="board" size={24} />
              </span>
              <h2>{t("reportStudio")}</h2>
              <p>{t("reportDescription")}</p>
              <span className="card-bottom">
                Native .report.json <Icon name="arrow" />
              </span>
            </button>
          </div>
          <section className="recent-section">
            <div className="section-header">
              <h2>{t("recent")}</h2>
              <span>{session?.recent?.length || 0}</span>
            </div>
            {session?.recent?.length ? (
              session.recent.map((item: any, index: number) => (
                <button
                  className="recent-row"
                  key={index}
                  onClick={() =>
                    void openProject(
                      typeof item === "string"
                        ? item
                        : item.path || item.projectRoot,
                    )
                  }
                >
                  <Icon name="folder" />
                  <span>
                    <strong>
                      {item.name ||
                        (typeof item === "string"
                          ? item.split("/").pop()
                          : (item.path || "").split("/").pop())}
                    </strong>
                    <small>
                      {typeof item === "string"
                        ? item
                        : item.path || item.projectRoot}
                    </small>
                  </span>
                  <Icon name="chevron" size={16} />
                </button>
              ))
            ) : (
              <div className="recent-empty">
                <Icon name="folder" />
                <span>{t("noRecent")}</span>
              </div>
            )}
          </section>
          <div className="home-footer">
            <span>
              <i className="dot green" />
              {t("localNote")}
            </span>
            <button className="text-button" onClick={openGuide}>
              {t("help")} ↗
            </button>
          </div>
        </main>
      )}
      {screen === "open" && (
        <main className="setup-page">
          <button
            className="text-button back-link"
            onClick={() => setScreen("home")}
          >
            ← {t("home")}
          </button>
          <div className="setup-title">
            <span className="action-icon">
              <Icon name="folder" size={25} />
            </span>
            <h1>{t("openProject")}</h1>
            <p>{t("analysisIntro")}</p>
          </div>
          <div className="setup-card">
            <Field label={t("path")} hint={t("pathHint")}>
              <div className="input-with-button">
                <input
                  autoFocus
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                  placeholder={session?.cwd || "/path/to/project"}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && path) void openProject();
                  }}
                />
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void browse("open")}
                >
                  {t("browse")}
                </button>
              </div>
            </Field>
            <div className="notice">
              <Icon name="lock" />
              <span>
                {t("projectTrust")} {t("noPush")}
              </span>
            </div>
            <div className="setup-footer">
              <button className="button" onClick={() => setScreen("home")}>
                {t("cancel")}
              </button>
              <button
                className="button accent"
                disabled={busy || !path}
                onClick={() => void openProject()}
              >
                {busy ? t("loadingProject") : t("open")}
                <Icon name="arrow" size={16} />
              </button>
            </div>
          </div>
        </main>
      )}
      {screen === "wizard" && (
        <main className="setup-page wizard-page">
          <button
            className="text-button back-link"
            onClick={() => setScreen("home")}
          >
            ← {t("home")}
          </button>
          <div className="setup-title">
            <h1>{t("newProject")}</h1>
            <p>{t("createHint")}</p>
          </div>
          <div className="wizard-progress">
            {(["location", "framework", "styling", "review"] as Key[]).map(
              (step, index) => (
                <div
                  key={step}
                  className={
                    index === wizardStep
                      ? "current"
                      : index < wizardStep
                        ? "complete"
                        : ""
                  }
                >
                  <span>
                    {index < wizardStep ? (
                      <Icon name="check" size={14} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <strong>{t(step)}</strong>
                </div>
              ),
            )}
          </div>
          <div className="setup-card">
            {wizardStep === 0 && (
              <>
                <h2>{t("location")}</h2>
                <Field label={t("parentDirectory")}>
                  <div className="input-with-button">
                    <input
                      autoFocus
                      value={form.parentDirectory}
                      onChange={(e) =>
                        setForm({ ...form, parentDirectory: e.target.value })
                      }
                    />
                    <button
                      className="button"
                      onClick={() => void browse("create")}
                      disabled={busy}
                    >
                      {t("browse")}
                    </button>
                  </div>
                </Field>
                <Field label={t("projectName")}>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
                <div className="path-summary">
                  <span>{t("fullPath")}</span>
                  <code>
                    {form.parentDirectory}  ·  {form.name}
                  </code>
                </div>
              </>
            )}
            {wizardStep === 1 && (
              <>
                <h2>{t("framework")}</h2>
                <div className="choice-grid">
                  <button
                    className={`choice-card ${form.framework === "vite" ? "selected" : ""}`}
                    onClick={() => setForm({ ...form, framework: "vite" })}
                  >
                    <strong>Vite + React</strong>
                    <Badge tone="accent">TypeScript</Badge>
                    <p>{t("viteHint")}</p>
                  </button>
                  <button
                    className={`choice-card ${form.framework === "next" ? "selected" : ""}`}
                    onClick={() => setForm({ ...form, framework: "next" })}
                  >
                    <strong>Next.js</strong>
                    <Badge>TypeScript</Badge>
                    <p>{t("nextHint")}</p>
                  </button>
                </div>
                <Field label={t("template")}>
                  <select
                    value={form.template}
                    onChange={(e) =>
                      setForm({ ...form, template: e.target.value })
                    }
                  >
                    <option value="blank">{t("blank")}</option>
                    <option value="dashboard">{t("dashboard")}</option>
                    <option value="form">{t("form")}</option>
                    <option value="operations">{t("console")}</option>
                  </select>
                </Field>
              </>
            )}
            {wizardStep === 2 && (
              <>
                <h2>{t("styling")}</h2>
                <Field label={t("styling")}>
                  <select
                    value={form.styling}
                    onChange={(e) =>
                      setForm({ ...form, styling: e.target.value })
                    }
                  >
                    <option value="css">{t("plain")}</option>
                    <option value="css-modules">{t("cssModules")}</option>
                    <option value="tailwind">{t("tailwind")}</option>
                  </select>
                </Field>
                <div className="notice">
                  <Icon name="layers" />
                  <div>
                    <strong>{t("styling")}</strong>
                    <p>{t(form.styling === "css-modules" ? "stylingModulesHint" : form.styling === "tailwind" ? "stylingTailwindHint" : "stylingCssHint")}</p>
                  </div>
                </div>
              </>
            )}
            {wizardStep === 3 && (
              <>
                <h2>{t("creationPlan")}</h2>
                <div className="path-summary">
                  <span>{t("fullPath")}</span>
                  <code>
                    {plan?.targetDirectory || `${form.parentDirectory}  ·  ${form.name}`}
                  </code>
                </div>
                <dl className="detail-list">
                  <div>
                    <dt>{t("framework")}</dt>
                    <dd>{form.framework} · TypeScript</dd>
                  </div>
                  <div>
                    <dt>{t("template")}</dt>
                    <dd>{form.template}</dd>
                  </div>
                  <div>
                    <dt>{t("styling")}</dt>
                    <dd>{form.styling}</dd>
                  </div>
                  <div>
                    <dt>{t("dependencies")}</dt>
                    <dd>
                      {Object.keys(plan?.dependencies || {}).join(", ") ||
                        "react, react-dom"}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("devDependencies")}</dt>
                    <dd>{Object.keys(plan?.devDependencies || {}).join(", ") || "—"}</dd>
                  </div>
                </dl>
                {!!plan?.commands?.length && (
                  <div className="notice">
                    <div><strong>{t("suggestedCommands")}</strong><pre>{plan.commands.join("\n")}</pre></div>
                  </div>
                )}
                {plan?.files && (
                  <details>
                    <summary>
                      {plan.files.length} {t("files")}
                    </summary>
                    <pre className="file-plan">
                      {Array.isArray(plan.files)
                        ? plan.files
                            .map((file: any) =>
                              typeof file === "string" ? file : file.path,
                            )
                            .join("\n")
                        : JSON.stringify(plan.files, null, 2)}
                    </pre>
                  </details>
                )}
                <div className="notice">
                  <Icon name="lock" />
                  <div>
                    <strong>{t("filesOnly")}</strong>
                    <p>{t("noCommands")}</p>
                  </div>
                </div>
                {plan?.warnings?.map((warning: string, index: number) => (
                  <p className="small muted" key={index}>
                    {warning}
                  </p>
                ))}
              </>
            )}
            <div className="setup-footer">
              <button
                className="button"
                onClick={() =>
                  wizardStep ? setWizardStep(wizardStep - 1) : setScreen("home")
                }
              >
                {t("back")}
              </button>
              {wizardStep < 3 ? (
                <button
                  className="button accent"
                  disabled={busy || !form.name || !form.parentDirectory}
                  onClick={() => {
                    if (wizardStep === 2)
                      void act(async () => {
                        setPlan(await api("create/plan", form));
                        setWizardStep(3);
                      });
                    else setWizardStep(wizardStep + 1);
                  }}
                >
                  {t("next")}
                  <Icon name="arrow" size={16} />
                </button>
              ) : (
                <button
                  className="button accent"
                  disabled={busy}
                  onClick={() => void createProject()}
                >
                  {busy ? t("working") : t("create")}
                  <Icon name="check" size={16} />
                </button>
              )}
            </div>
          </div>
        </main>
      )}
      {screen === "analysis" && report && (
        <main className="analysis-page">
          <button
            className="text-button back-link"
            onClick={() => setScreen("home")}
          >
            ← {t("home")}
          </button>
          <div className="analysis-title">
            <div>
              <div className="eyebrow">{t("projectAnalysis")}</div>
              <h1>{report.name}</h1>
              <code>{report.projectRoot}</code>
              <p>{t("analysisIntro")}</p>
            </div>
            <Badge tone="green">
              <Icon name="lock" size={12} />
              {t("staticInspection")}
            </Badge>
          </div>
          <div className="analysis-card">
            {renderAnalysis()}
            <div className="analysis-actionbar">
              <div className="analysis-choice">
                <button
                  className="button accent"
                  disabled={busy || report.readiness.state === "UNSUPPORTED"}
                  title={evidence(report.readiness.reason)}
                  onClick={() => void act(startApprovedPreview)}
                >
                  {report.readiness.state === "UNSUPPORTED"
                    ? t("unsupported")
                    : report.detected.framework === "nextjs" ? t("nextStartRuntime") : t("startPreview")}
                  <Icon name="play" size={15} />
                </button>
                <p>{t(report.detected.framework === "nextjs" ? "nextApprovalHint" : "startPreviewHint")}</p>
              </div>
            </div>
          </div>
        </main>
      )}
      {screen === "studio" && report && (
        <>
          <header
            className="studio-header"
            data-draft-count={draftCount}
            data-draft-open={draftOpen ? "true" : "false"}
          >
            <IconButton icon="exit" label={t("leaveWorkspace")} onClick={leaveProject} />
            <button
              className="project-switch"
              title={report.projectRoot}
              onClick={() => draftOpen ? setModal("leave-project") : setScreen("analysis")}
            >
              <Icon name="folder" size={15} />
              <span>{report.name}</span>
            </button>
            <div className="mode-control" role="tablist" aria-label={t("editorMode")}>
              {(["design", "code"] as const).map((value) => (
                <button key={value} role="tab" aria-selected={mode === value} className={mode === value ? "active" : ""} onClick={() => setMode(value)}>
                  {t(value)}
                </button>
              ))}
            </div>
            <div className="canvas-actions draft-actions">
              {buildStatus && (
                    <span role="status" className={`build-status ${buildStatus.state}`}>
                      {buildStatus.message}
                    </span>
                  )}
              <IconButton icon="undo" label={t("undoShort")} title={`${t("undoShort")} (Ctrl/Cmd+Z)`}
                disabled={busy || (draftOpen ? draftCount === 0 : !checkpoint)} onClick={requestUndo} />
              <IconButton icon="redo" label={t("redoShort")} title={`${t("redoShort")} (Ctrl/Cmd+Shift+Z)`}
                disabled={busy || !draftRedo} onClick={() => void redoDraft()} />
              <button
                className="ui-button primary"
                disabled={!Object.keys(pendingValues).length && (busy || !draftOpen || draftCount === 0)}
                aria-keyshortcuts="Control+S Meta+S"
                onClick={() => { if (busy) pendingSave.current = true; else void saveDraft(); }}
              >
                {t("save")}
              </button>
              <button
                className="ui-button"
                disabled={busy || buildStatus?.state === "running"}
                title={
                  language === "id"
                    ? "Simpan draft lalu jalankan npm run build pada project"
                    : "Save the draft, then run the project's npm run build"
                }
                onClick={() => void saveAndBuild()}
              >
                {draftOpen && draftCount > 0 ? "Save & Build" : "Build"}
              </button>
                  <details
                    className="canvas-more"
                    ref={canvasMore}
                    onBlur={event => {
                      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                    }}
                    onKeyDown={event => {
                      if (event.key !== "Escape" || !event.currentTarget.open) return;
                      event.preventDefault();
                      event.stopPropagation();
                      event.currentTarget.open = false;
                      event.currentTarget.querySelector("summary")?.focus();
                    }}
                  >
                    <summary aria-label={language === "id" ? "Aksi lain" : "More actions"}><Icon name="more" size={16} /></summary>
                    <div className="canvas-more-menu">
                      <button
                        disabled={busy || !draftOpen || !preview}
                        onClick={() => { if (canvasMore.current) canvasMore.current.open = false; void refreshDraftPreview(); }}
                      >
                        {language === "id" ? "Tampilkan draft" : "Preview draft"}
                      </button>
                      <button disabled={busy || !draftOpen} onClick={() => { if (canvasMore.current) canvasMore.current.open = false; void discardDraft(); }}>
                        {language === "id" ? "Buang draft" : "Discard Draft"}
                      </button>
                    </div>
                  </details>
            </div>
            <div className="header-end">
              <IconButton icon="panel-left" label={t("toggleLeftPanel")} pressed={panels.left} onClick={() => panels.setLeft(!panels.left)} />
              <IconButton icon="panel-right" label={t("toggleRightPanel")} pressed={panels.right} onClick={() => panels.setRight(!panels.right)} />
              {languageControl}
              {themeControl}
              <IconButton icon="help" label={t("help")} onClick={openGuide} />
            </div>
          </header>
          <div
            className={`ui-frame ${panels.left ? "left-open" : ""}`}
            style={{ "--ui-left": `${leftWidth}px`, "--ui-right": `${rightWidth}px` } as React.CSSProperties}
          >
            <aside className={`ui-panel left left-panel ${panels.left ? "" : "folded"}`}>
              <PanelTabs label={t("toolsPanel")} folded={!panels.left} value={leftTab}
                tabs={[{ id: "layers", label: t("tabLayers"), icon: "layers" }, { id: "add", label: t("tabAdd"), icon: "add" }, { id: "files", label: t("tabFiles"), icon: "folder" }]}
                onChange={(tab) => { setLeftTab(tab); panels.setLeft(true); }} />
              {panels.left && <div className="ui-panel-body" role="tabpanel" aria-label={t(leftTab === "layers" ? "tabLayers" : leftTab === "add" ? "tabAdd" : "tabFiles")}>
                {leftTab === "layers" && <>
                  <div className="ui-tree-tools">
                    <input type="search" aria-label={t("searchLayers")} placeholder={t("searchLayers")} value={layerSearch} onChange={(event) => setLayerSearch(event.target.value)} />
                    <span className="ui-hint layer-file" title={shownLayerFile}>{shownLayerFile}</span>
                  </div>
                  {layerTree}
                </>}
                {leftTab === "add" && <>
                  <div className="ui-tree-tools">
                    <input type="search" aria-label={t("search")} placeholder={t("search")} value={componentSearch} onChange={(event) => setComponentSearch(event.target.value)} />
                    <div
                      className={`component-drop-target ${takesNew(selected) ? "ready" : ""}`}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const tag = event.dataTransfer.getData("uiux/tag"), componentId = event.dataTransfer.getData("uiux/component");
                        const component = report.components.find((candidate) => candidate.id === componentId);
                        if (component) addToSelection((target) => stageDroppedComponent(target, component));
                        else if (tag) addToSelection((target) => stageDroppedElement(target, tag));
                      }}
                    >
                      {pendingInsert ? `${t("addingComponent")} ${pendingInsert}…`
                        : takesNew(selected) ? <>{t("addInside")} <code>{selected.tag}</code> <span title={`${selected.source.file}:${selected.source.line}`}>{selected.source.file.split("/").at(-1)}:{selected.source.line}</span></>
                        : t(selected ? "unsupportedInsertTarget" : "chooseInsertTarget")}
                    </div>
                  </div>
                  {!normalizedComponentSearch && NEW_ELEMENTS.map((group) => <Section key={group.id} id={group.id} title={t(group.title)}>
                    <div className="ui-palette primitive-grid">
                      {group.items.map((item) => (
                        <button key={item.id} type="button" draggable title={`${t(item.label)} · ${t("dragWritesDirectly")}`}
                          onDragStart={(event) => startPaletteDrag(event, "uiux/tag", item.id)}
                          onDragEnd={() => setDraggingPalette(false)}
                          onClick={() => addToSelection((target) => stageDroppedElement(target, item.id))}>
                          <Icon name={item.icon} size={16} /><span>{t(item.label)}</span>
                        </button>
                      ))}
                    </div>
                  </Section>)}
                  <Section id="react-components" title={t("projectComponents")}>
                    {!projectCatalog.length && <p className="ui-hint">{t("noProjectComponents")}</p>}
                    <div className="ui-palette project-component-list">
                      {projectCatalog.map((component) => (
                        <button key={component.id} type="button" draggable title={`${component.name} · ${component.source.file}`}
                          onDragStart={(event) => startPaletteDrag(event, "uiux/component", component.id)}
                          onDragEnd={() => setDraggingPalette(false)}
                          onClick={() => addToSelection((target) => stageDroppedComponent(target, component))}>
                          <Icon name={componentPaletteIcon(component.name)} size={16} /><span>{component.name}</span>
                        </button>
                      ))}
                    </div>
                  </Section>
                  <InsertElement busy={busy} inside={takesNew(selected)} beside={!!selected && takesNeighbour(selected)} tr={t} onInsert={(extra) => void stage("insert", extra)} />
                </>}
                {leftTab === "files" && <>
                  <div className="ui-tree-tools">
                    <input type="search" aria-label={t("sourceSearch")} placeholder={t("sourceSearch")} value={pageSearch} onChange={(event) => setPageSearch(event.target.value)} />
                  </div>
                  {sourceExplorer}
                </>}
              </div>}
            </aside>
            {panels.left && <PanelResizer side="left" label={t("resizeLeft")} width={leftWidth} onResize={resizeLeft} />}
            <section className="ui-canvas canvas-panel">
              <div className="page-tabs" role="tablist" aria-label="Open pages">
                {pageTabs.map((tab) => (
                  <div className={`page-tab ${tab.id === activeTabId ? "active" : ""}`} key={tab.id}>
                    <button
                      role="tab"
                      aria-selected={tab.id === activeTabId}
                      title={tab.path}
                      onClick={() => switchTab(tab.id)}
                    >
                      {tab.name}
                      {tabDirty(tab) && <span className="tab-dirty" aria-label="Unsaved">•</span>}
                    </button>
                    <button
                      className="tab-close"
                      disabled={busy || tabSwitching}
                      aria-label={`Close ${tab.name}`}
                      onClick={() => closeTab(tab.id)}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
              {mode === "design" && preview && !interacting && <ToolStrip word={t} tools={["select", "text", "hand"]} value={tool} onChange={setTool}
                onColor={(color) => { rememberColor(color); applyColor(color); }} />}
              <div className="canvas-toolbar">
                <div className="route-control">
                  <select
                    aria-label={t("selectRoute")}
                    value={route}
                    onChange={(e) => openTab(e.target.value)}
                  >
                    {[
                      ...new Set(["/", ...report.routes.map((r) => r.path)]),
                    ].map((path) => (
                      <option key={path}>{path}</option>
                    ))}
                  </select>
                  <Badge tone={previewState === "ready" ? "green" : "neutral"}>
                    {!preview
                      ? t("staticInspection")
                      : previewState === "ready"
                        ? draftOpen ? (draftPreviewStale ? (language === "id" ? "Preview lama" : "Preview out of date") : (language === "id" ? "Preview draft" : "Draft preview")) : "Live"
                        : previewState === "error"
                          ? t("error")
                          : t("working")}
                  </Badge>
                </div>
                <div className="viewport-controls">
                  <select
                    value={viewport}
                    aria-label={t("viewport")}
                    onChange={(e) => setViewport(e.target.value)}
                  >
                    <option value="desktop">{t("desktop")} · 1280</option>
                    <option value="tablet">{t("tablet")} · 768</option>
                    <option value="mobile">{t("mobile")} · 390</option>
                    <option value="panel">{t("panelWidth")}</option>
                  </select>
                  <button
                    className="mini-button"
                    onClick={() => zoomBy(-1)}
                    aria-label="Zoom out"
                  >
                    <Icon name="line" size={14} />
                  </button>
                  <button
                    className="zoom-label"
                    onClick={() => setZoom(0)}
                    aria-pressed={zoom === 0}
                    aria-label={`${t("zoomFit")} · ${zoomPercent}%`}
                    title={t("zoomFit")}
                  >
                    {zoomPercent}%
                  </button>
                  <button
                    className="mini-button"
                    onClick={() => zoomBy(1)}
                    aria-label="Zoom in"
                  >
                    <Icon name="add" size={14} />
                  </button>
                </div>
                <div className="canvas-actions">
                  {designTarget && (
                    <button className="ui-button" onClick={() => openTab("/")}>
                      {t("appPreview")}
                    </button>
                  )}
                  {preview && designTarget && (
                    <button
                      className="ui-button"
                      aria-pressed={interacting}
                      title={t("interactHint")}
                      disabled={previewState !== "ready"}
                      onClick={() => {
                        if (!interacting) flash(t("interactHint"));
                        setInteracting(!interacting);
                      }}
                    >
                      {t("interact")}
                    </button>
                  )}
                  {preview && (
                    <IconButton icon="refresh" label={t("refresh")} onClick={() => {
                      if (frame.current) {
                        setPreviewState("starting");
                        frame.current.src = frame.current.src;
                      }
                    }} />
                  )}
                  <button
                    className="ui-button"
                    disabled={
                      tabSwitching || (!preview && report.readiness.state === "UNSUPPORTED")
                    }
                    title={evidence(report.readiness.reason)}
                    onClick={() =>
                      void act(async () => {
                        if (preview) {
                          await api("preview/stop", {});
                          setPreview(null);
                          setDesignTarget(null);
                          setPreviewState("stopped");
                          flash(t("stopped"));
                          return;
                        }
                        await startApprovedPreview();
                      })
                    }
                  >
                    {preview
                      ? t("cancelPreview")
                      : report.readiness.state === "UNSUPPORTED"
                        ? t("unsupported")
                        : t("startPreview")}
                  </button>
                </div>
              </div>
              {sourceChanged && (
                <div className="conflict-banner">
                  {t("conflict")}
                  <button
                    onClick={() =>
                      void act(async () =>
                        applyReport(await api("analyze", {})),
                      )
                    }
                  >
                    {t("rescan")}
                  </button>
                </div>
              )}
              {projectSwitched && <div className="conflict-banner" role="alert">{t("projectSwitched")}</div>}
              {watchingIncomplete && <div className="conflict-banner" role="status">{t("watchingIncomplete")}</div>}
              {preview && report.detected.styling.includes("tailwind") && <div className="conflict-banner" role="status">{t("previewStylingWarning")}</div>}
              {boardKey && preview && mode === "design" && (
                <ComponentBoards key={boardKey} storageKey={`uiux-component-boards:${boardKey}`}
                  stories={report.storyPresets?.filter(preset => preset.componentId === designTarget) ?? []}
                  declaredProps={report.components.find(item => item.id === designTarget)?.props ?? []}
                  providers={report.components.filter(item => isBoardProvider(item, designTarget))}
                  providerIds={boardProviderIds[boardKey] ?? []}
                  changingProvider={changingProvider || tabSwitching}
                  onProviderChange={async providerIds => {
                    const component = report.components.find(item => item.id === designTarget);
                    if (!component || changingProviderRef.current || navigatingTab.current) return;
                    changingProviderRef.current = true;
                    setChangingProvider(true);
                    setError("");
                    try {
                      await api("preview/design", { approved: true, file: component.source.file, componentName: component.name,
                        providerIds });
                      setBoardProviderIds(ids => ({ ...ids, [boardKey]: providerIds }));
                      setPreviewState("starting");
                      setPreviewRevision(revision => revision + 1);
                    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
                    finally {
                      changingProviderRef.current = false;
                      setChangingProvider(false);
                      const queued = tabNavigation.current;
                      if (queued) void activateTab(queued.target, queued.after, queued.startingPreview);
                    }
                  }}
                  ready={!changingProvider && !tabSwitching && previewState === "ready"} tr={t}
                  onApply={props => {
                    lastBoardProps.current.set(boardKey, props);
                    setSelectionWarning("");
                    sendBoardProps(props);
                  }} />
              )}
              {preview?.stylesIncomplete && mode === "design" && (
                <p className="canvas-fidelity" role="note">{t("stylesIncomplete")}</p>
              )}
              <div
                ref={measureCanvas}
                className={`canvas-area ${mode === "code" ? "code-area" : ""}`}
              >
                {mode === "code" ? (
                  <div key="source" className="canvas-source" ref={codeViewport}>
                    <div className="source-file-label">
                      <Icon name="file" size={15} />
                      {codeFile || selected?.source.file || t("sourceReadOnly")}
                      {codeRevealLine ? ` · ${t("sourceLine").replace("{line}", String(codeRevealLine))}` : ""}
                      {editorSource && <a className="text-button source-editor-link" href={editorSource}>{t("openInVSCode")}</a>}
                    </div>
                    {codeSearchOpen && <div className="code-find" role="search">
                      <input ref={codeSearchInput} aria-label={t("findInCode")} placeholder={t("findInCode")} value={codeSearch} onChange={(event) => setCodeSearch(event.target.value)} onKeyDown={(event) => {
                        if (event.key === "Escape") { setCodeSearchOpen(false); event.stopPropagation(); }
                        if (event.key === "Enter" && codeMatches.length) { event.preventDefault(); setCodeMatch((current) => (current + (event.shiftKey ? -1 : 1) + codeMatches.length) % codeMatches.length); }
                      }} />
                      <span aria-live="polite">{codeMatches.length ? `${codeMatch + 1}/${codeMatches.length}${codeMatches.length === 2000 ? "+" : ""}` : `0/0`}</span>
                      <button className="button" aria-label={t("previousMatch")} disabled={!codeMatches.length} onClick={() => setCodeMatch((current) => (current - 1 + codeMatches.length) % codeMatches.length)}><Icon name="forward" size={15} /></button>
                      <button className="button" aria-label={t("nextMatch")} disabled={!codeMatches.length} onClick={() => setCodeMatch((current) => (current + 1) % codeMatches.length)}><Icon name="backward" size={15} /></button>
                      <button className="button" aria-label={t("closeSearch")} onClick={() => setCodeSearchOpen(false)}><Icon name="close" size={15} /></button>
                    </div>}
                    <p className="small muted">{codeAnchorStale ? t("sourceAnchorStale") : t("sourceEditHint")}</p>
                    <pre ref={codeSource}>{codeSearchOpen && codeMatches.length ? <>{codeMatches.map((start, index) => <span key={start}>{source.slice(index ? codeMatches[index - 1] + codeSearch.length : 0, start)}<mark data-current-match={index === codeMatch}>{source.slice(start, start + codeSearch.length)}</mark></span>)}{source.slice(codeMatches[codeMatches.length - 1] + codeSearch.length)}</> : activeCodeLine ? <>{source.slice(0, activeCodeLine.start)}<span className="source-anchor" data-source-anchor>{source.slice(activeCodeLine.start, activeCodeLine.end)}</span>{source.slice(activeCodeLine.end)}</> : source || t("selectHint")}</pre>
                  </div>
                ) : preview ? (
                  <div className="frame-stage" style={canvasSize.width ? { width: pageWidth * canvasScale, height: canvasSize.height } : undefined}>
                    {previewState === "starting" && <div className="canvas-loading" role="status">{t("working")}</div>}
                    {draggingPalette && (
                      <div
                        className={`canvas-drop-overlay ${dropsAtPointer ? "at-pointer" : ""}`}
                        onDragOver={(event) => {
                          event.preventDefault();
                          event.dataTransfer.dropEffect = "copy";
                          if (dropsAtPointer) postToCanvas({ type: "uiux:drag-over", ...canvasPoint(event) });
                        }}
                        onDragLeave={() => postToCanvas({ type: "uiux:drag-over" })}
                        onDrop={dropPaletteOnCanvas}
                      >
                        {!dropsAtPointer && <>
                          <Icon name="plus" size={28} />
                          <strong>{t("releaseToAdd")}</strong>
                          <span>
                            {selected?.tag
                              ? `${t("addInside")} ${selected.tag}`
                              : t("simpleDropError")}
                          </span>
                        </>}
                      </div>
                    )}
                    <div
                      className={`frame-shell ${viewport}`}
                      aria-busy={previewState === "starting"}
                      onPointerDown={(event) => {
                        // Only while the canvas waits for an edit: its frame ignores the pointer, so choose from here.
                        // The press, because Ctrl+click on macOS has no click event.
                        if (event.button === 0 && previewState === "ready") postToCanvas({ type: "uiux:pick-at", ...canvasPoint(event), additive: event.ctrlKey || event.metaKey || event.shiftKey });
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        if (previewState === "ready" && !isSelectionClick(event)) postToCanvas({ type: "uiux:pick-at", ...canvasPoint(event), menu: true });
                      }}
                      style={canvasSize.width ? { width: pageWidth, height: pageHeight, transform: `scale(${canvasScale})` } : undefined}
                    >
                      <iframe
                        ref={frame}
                        src={frameSrc}
                        style={{ visibility: tabSwitching || previewState === "starting" ? "hidden" : undefined, pointerEvents: draftOpen && draftPreviewStale && !interacting ? "none" : undefined }}
                        title={t("preview")}
                        onLoad={sendMode}
                        sandbox="allow-scripts allow-forms allow-same-origin allow-modals allow-downloads"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="canvas-empty">
                    <div className="canvas-empty-icon">
                      <Icon
                        name="layers"
                        size={32}
                      />
                    </div>
                    <h2>
                      {t("previewMissing")}
                    </h2>
                    <p>
                      {report.readiness.state === "UNSUPPORTED"
                          ? t("previewUnavailable")
                          : t("previewHint")}
                    </p>
                    <button
                      className="button accent"
                      disabled={report.readiness.state === "UNSUPPORTED"}
                      title={evidence(report.readiness.reason)}
                      onClick={() => setModal("preview")}
                    >
                      <Icon name="play" size={15} />
                      {report.readiness.state === "UNSUPPORTED"
                        ? t("unsupported")
                        : t("startPreview")}
                    </button>
                  </div>
                )}
              </div>
              <div className="canvas-breadcrumb">
                <span>
                  <Icon
                    name="code"
                    size={13}
                  />
                  {t(mode)}
                </span>
                <span className="breadcrumb-path">
                  {selected
                    ? `${selected.ownerComponent || report.name} › ${selected.tag}`
                    : report.name}
                </span>
                <span className="canvas-dimensions">
                  {Math.round(pageWidth)} × {Math.round(pageHeight)} px · {zoomPercent}%
                </span>
              </div>
            </section>
            {panels.right && <PanelResizer side="right" label={t("resizeRight")} width={rightWidth} onResize={resizeRight} />}
            {panels.right && renderInspector()}
          </div>
          <section className={`bottom-panel ${bottomOpen ? "expanded" : ""}`}>
            <div className="bottom-toolbar">
              <div role="tablist" aria-label={t("analysis")}>
                {(
                  ["analysis", "problems", "changes", "logs"] as Key[]
                ).map((tab) => (
                  <button
                    role="tab"
                    aria-selected={bottomTab === tab && bottomOpen}
                    className={bottomTab === tab && bottomOpen ? "active" : ""}
                    key={tab}
                    onClick={() => {
                      setBottomTab(tab);
                      setBottomOpen(true);
                    }}
                  >
                    {t(tab)}
                    {tab === "changes" && (draftCount > 0 || patch) && (
                      <span className="tab-count">{draftCount || 1}</span>
                    )}
                    {tab === "problems" && report.warnings.length > 0 && (
                      <span className="tab-count neutral">
                        {report.warnings.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div className="bottom-actions">
                {patch && (
                  <>
                    <button
                      className="text-button"
                      disabled={busy}
                      onClick={() => void discard()}
                    >
                      {t("discard")}
                    </button>
                    <button
                      className="button accent small-button"
                      onClick={() => setModal("review")}
                    >
                      {t("reviewChanges")}
                    </button>
                  </>
                )}
                <button
                  className="icon-button"
                  aria-label={t(bottomOpen ? "collapse" : "expand")}
                  onClick={() => setBottomOpen(!bottomOpen)}
                >
                  <span className={`bottom-caret ${bottomOpen ? "open" : ""}`} aria-hidden="true" />
                </button>
              </div>
            </div>
            {bottomOpen && (
              <div className="bottom-content">
                {bottomTab === "analysis" && renderAnalysis(true)}
                {bottomTab === "changes" && (
                  <>
                    {draftFiles.length > 0 && (
                      <ul className="change-list" aria-label={t("changes")}>
                        {changeEntries.map((entry) => (
                          <li key={entry.id}>
                            <button className="text-button change-source" onClick={() => openSourceFile(entry.file, entry.anchor)}>
                              <span className="change-object">{entry.object}</span>
                              <span className="change-action">{entry.action}</span>
                              <code>{entry.file}</code>
                            </button>
                          </li>
                        ))}
                        {draftFiles.filter(file => !changeEntries.some(entry => entry.file === file)).map(file => (
                          <li key={file}>
                            <button className="text-button change-source" onClick={() => openSourceFile(file, null)}><code>{file}</code></button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {(patch || draftFiles.length === 0) && renderDiff()}
                  </>
                )}
                {bottomTab === "problems" && (
                  <div className="problem-list">
                    {report.warnings.length ? (
                      renderWarnings(report.warnings)
                    ) : (
                      <p className="muted">{t("noWarnings")}</p>
                    )}
                  </div>
                )}
                {bottomTab === "logs" && (
                  <pre className="console-output">
                    {logs.length ? logs.join("\n") : t("noOutput")}
                  </pre>
                )}
              </div>
            )}
          </section>
          <footer className="statusbar">
            <span>
              <i className={`dot ${patch ? "amber" : "green"}`} />
              {busy ? t("working") : patch ? t("modified") : t("ready")}
            </span>
            <span>
              {report.detected.framework} · {report.coverage.filesInspected}{" "}
              {t("scanned")}
            </span>
            <span className="multi-select-hint" title={multiSelectHint}>
              {multiSelectHint} {t("multiSelect")}
            </span>
            {lockedCount > 0 && <span className="locked-count" role="status"><Icon name="lock" size={12} /> {t("lockedByCode").replace("{count}", String(lockedCount))}</span>}
            <span className="statusbar-end">{t("noPush")}</span>
          </footer>
        </>
      )}
      {menu && screen === "studio" && <ContextMenu menu={menu} label={t("canvasMenu")} onClose={() => setCanvasMenu(null)} />}
      {modal === "picture" && picturePlace && report && <Modal closeLabel={t("close")} title={t("choosePicture")} onClose={() => setPicturePlace(null)} wide>
        <ImagePicker project={report.projectRoot} withText={!!picturePlace.position} tr={t} onChoose={usePicture} onClose={() => setPicturePlace(null)} />
      </Modal>}
      {modal === "leave-project" && (
        <Modal
          closeLabel={t("close")}
          title={t("leaveWorkspaceTitle")}
          onClose={() => setModal(null)}
        >
          <p>{t("leaveWorkspaceMessage")}</p>
          <p role="alert">
            {language === "id"
              ? `Ada draft belum disimpan (${draftCount}). Pilih simpan atau buang sebelum keluar.`
              : `Unsaved draft (${draftCount}). Save or discard it before leaving.`}
          </p>
          {pageTabs.length > 0 && (
            <ul className="tab-summary">
              {pageTabs.map((tab) => (
                <li key={tab.id}>
                  {tab.name} · {tabDirty(tab) ? (language === "id" ? "belum disimpan" : "unsaved") : (language === "id" ? "bersih" : "clean")}
                </li>
              ))}
            </ul>
          )}
          <p className="small muted">{t("leaveWorkspaceHint")}</p>
          {preview && <p className="small muted">{t("leavePreviewHint")}</p>}
          <div className="modal-footer">
            <button className="button" onClick={() => setModal(null)}>
              {t("stayInWorkspace")}
            </button>
            <button
              className="button"
              disabled={busy}
              onClick={() => {
                void discardDraft().then((discarded) => {
                  if (!discarded) return;
                  setModal(null);
                  setScreen("home");
                });
              }}
            >
              {language === "id" ? "Buang & keluar" : "Discard & leave"}
            </button>
            <button
              className="button accent"
              disabled={busy}
              onClick={() => {
                void saveDraft().then((saved) => {
                  if (!saved) return;
                  setModal(null);
                  setScreen("home");
                });
              }}
            >
              {language === "id" ? "Simpan & keluar" : "Save & leave"}
            </button>
          </div>
        </Modal>
      )}
      {modal === "language" && (
        <Modal
          closeLabel={t("close")}
          title={t("chooseLanguage")}
          onClose={() => {
            localStorage.setItem("uiux-language", language);
            setModal(null);
          }}
        >
          <p className="muted">{t("firstLanguage")}</p>
          <div className="language-options">
            <button
              className={`language-option ${language === "en" ? "selected" : ""}`}
              onClick={() => switchLanguage("en")}
            >
              <strong>English</strong>
              <span>Build visually. Keep your source.</span>
            </button>
            <button
              className={`language-option ${language === "id" ? "selected" : ""}`}
              onClick={() => switchLanguage("id")}
            >
              <strong>Bahasa Indonesia</strong>
              <span>Bangun visual, kendalikan source code.</span>
            </button>
          </div>
          <p className="small muted">{t("languageHint")}</p>
          <div className="modal-footer">
            <button
              className="button accent"
              onClick={() => {
                localStorage.setItem("uiux-language", language);
                setModal(null);
              }}
            >
              {t("continue")}
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </Modal>
      )}
      {modal === "close-tab" && closeTabId && (() => {
        const tab = pageTabs.find((candidate) => candidate.id === closeTabId);
        if (!tab) return null;
        const dismiss = () => { setModal(null); setCloseTabId(null); };
        const finish = () => removeTab(tab.id, dismiss);
        return (
          <Modal closeLabel={t("close")} title={`${t("close")}: ${tab.name}`} onClose={() => { if (!busy && !tabSwitching) dismiss(); }}>
            <p>{t("closeTabDraftHint")}</p>
            <ul aria-label={t("draftAffectedFiles")}>
              <li><code>{tab.file}</code></li>
            </ul>
            <div className="modal-footer">
              <button className="button" disabled={busy || tabSwitching} onClick={dismiss}>{t("stayInWorkspace")}</button>
              <button className="button" disabled={busy || tabSwitching} onClick={() => void discardDraft(tab.file).then(discarded => { if (discarded) finish(); })}>{t("discardFileDraftAndClose")}</button>
              <button className="button" disabled={busy || tabSwitching} onClick={() => void saveDraft(tab.file).then(saved => { if (saved) finish(); })}>{t("saveFileDraftAndClose")}</button>
              <button className="button accent" disabled={busy || tabSwitching} onClick={finish}>{t("closeTabKeepDraft")}</button>
            </div>
          </Modal>
        );
      })()}
      {modal === "review" && (
        <Modal
          closeLabel={t("close")}
          title={t("reviewChanges")}
          onClose={() => setModal(null)}
          wide
        >
          {renderDiff()}
          <div className="modal-footer">
            <button className="button" onClick={() => setModal(null)}>
              {t("backDesign")}
            </button>
            {patch && (
              <>
                <button
                  className="button danger-quiet"
                  disabled={busy}
                  onClick={() => void discard()}
                >
                  {t("discard")}
                </button>
                <button
                  className="button accent"
                  disabled={busy || sourceChanged}
                  onClick={() => void apply()}
                >
                  <Icon name="check" size={16} />
                  {busy ? t("working") : t("apply")}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {modal === "guide" && (
        <Modal
          closeLabel={t("close")}
          title={t("interactiveGuide")}
          onClose={() => setModal(null)}
          wide
        >
          <div className="guide-layout">
            <nav className="guide-steps" aria-label={t("interactiveGuide")}>
              {guideSteps.map((item, index) => (
                <button
                  key={item.title}
                  className={guideStep === index ? "active" : ""}
                  aria-current={guideStep === index ? "step" : undefined}
                  onClick={() => setGuideStep(index)}
                >
                  <span>{index + 1}</span>
                  {item.title}
                </button>
              ))}
            </nav>
            <section className="guide-content">
              <div className="guide-illustration">
                <Icon name={guideSteps[guideStep].icon} size={32} />
              </div>
              <span className="guide-progress">
                {t("step")} {guideStep + 1} / {guideSteps.length}
              </span>
              <h3>{guideSteps[guideStep].title}</h3>
              <p>{guideSteps[guideStep].body}</p>
              {guideStep === 0 && (
                <div
                  className="guide-workflow"
                  aria-label={t("guideWorkflowLabel")}
                >
                  {[
                    ["folder", "guideWorkflowOpen"],
                    ["search", "guideWorkflowAnalyze"],
                    ["desktop", "guideWorkflowPreview"],
                    ["board", "guideWorkflowEdit"],
                    ["check", "guideWorkflowReview"],
                  ].map(([icon, label], index) => (
                    <div className="guide-workflow-step" key={label}>
                      <span>
                        <Icon name={icon} size={17} />
                      </span>
                      <strong>{t(label as Key)}</strong>
                      {index < 4 && <i aria-hidden="true">→</i>}
                    </div>
                  ))}
                </div>
              )}
              {!!guideSteps[guideStep].bullets.length && (
                <ul className="guide-bullets">
                  {guideSteps[guideStep].bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
              {guideSteps[guideStep].shortcuts && <Shortcuts workspace="react" language={language} />}
              {guideStep === 0 ? (
                <div className="guide-choices">
                  <button
                    className="button"
                    onClick={() => {
                      setModal(null);
                      setScreen("open");
                    }}
                  >
                    <Icon name="folder" size={15} />
                    {t("openProject")}
                  </button>
                  <button
                    className="button"
                    onClick={() => {
                      setModal(null);
                      setScreen("wizard");
                      setWizardStep(0);
                    }}
                  >
                    <Icon name="plus" size={15} />
                    {t("newProject")}
                  </button>
                </div>
              ) : (
                report && (
                  <button
                    className="button guide-context-action"
                    onClick={() => {
                      const action = guideSteps[guideStep].action;
                      setModal(null);
                      if (action === "analysis") {
                        setScreen("analysis");
                        return;
                      }
                      setScreen("studio");
                      if (action === "pages" || action === "tree") {
                        setLeftTab(action === "tree" ? "files" : "layers");
                        panels.setLeft(true);
                      } else if (action === "preview") {
                        setModal("preview");
                      } else if (action === "components") {
                        setLeftTab("add");
                        panels.setLeft(true);
                      } else if (action === "props" || action === "events") {
                        setInspectorTab("props");
                        panels.setRight(true);
                      } else if (action === "layout" || action === "duplicate") {
                        setInspectorTab("design");
                        panels.setRight(true);
                      } else if (action === "direct") {
                        setBottomOpen(true);
                        setBottomTab("problems");
                      } else if (action === "review") {
                        setBottomOpen(true);
                        setBottomTab("changes");
                      }
                    }}
                  >
                    {t("startExploring")}
                    <Icon name="arrow" size={15} />
                  </button>
                )
              )}
            </section>
          </div>
          <div className="modal-footer guide-footer">
            <button className="button" onClick={() => setModal("about")}>
              {t("aboutTool")}
            </button>
            <button
              className="button"
              disabled={guideStep === 0}
              onClick={() => setGuideStep((step) => Math.max(0, step - 1))}
            >
              {t("previous")}
            </button>
            <button
              className="button accent"
              onClick={() => {
                if (guideStep === guideSteps.length - 1) setModal(null);
                else setGuideStep((step) => step + 1);
              }}
            >
              {guideStep === guideSteps.length - 1 ? t("finish") : t("next")}
            </button>
          </div>
        </Modal>
      )}
      {modal === "history" && (
        <Modal closeLabel={t("close")} title={t("changeHistory")} onClose={() => setModal(null)}>
          <p className="small muted">{t("historyHint")}</p>
          <ol className="history-list">
            {releaseHistory.map((entry) => <li key={entry.commit}>
              <time dateTime={entry.publishedAt}>{new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.publishedAt))}</time>
              {"kind" in entry && entry.kind === "prepared" && <span>{t("historyPrepared")} · </span>}
              <code>{entry.commit}</code>
              <p>{entry[language]}</p>
            </li>)}
          </ol>
        </Modal>
      )}
      {modal === "about" && (
        <Modal
          closeLabel={t("close")}
          title={t("about")}
          onClose={() => setModal(null)}
        >
          <div className="about-brand">
            <span className="brand-icon">
              <Icon name="code" size={24} />
            </span>
            <div>
              <h3>React UI/UX Tool</h3>
              <span>{t("createdBy")}</span>
            </div>
          </div>
          <p>{t("aboutDescription")}</p>
          <dl className="detail-list">
            <div>
              <dt>{t("version")}</dt>
              <dd>{session?.version || "0.1.0"}</dd>
            </div>
            <div>
              <dt>{t("license")}</dt>
              <dd>MIT © 2026 RA</dd>
            </div>
            <div>
              <dt>Origin</dt>
              <dd>
                <code>RA::react-uiux-tool::2026</code>
              </dd>
            </div>
          </dl>
          <p className="small muted">{t("licenseEthics")}</p>
          <div className="guide-links">
            <a className="button" href="/LICENSE" target="_blank" rel="noreferrer">
              {t("license")}
            </a>
            <a
              className="button"
              href="/THIRD_PARTY_NOTICES.md"
              target="_blank"
              rel="noreferrer"
            >
              {t("thirdPartyNotices")}
            </a>
            <a
              className="button"
              href="/INSPIRATION.md"
              target="_blank"
              rel="noreferrer"
            >
              {t("inspirationCredits")}
            </a>
          </div>
          <h3>{t("shortcuts")}</h3>
          <Shortcuts workspace="react" language={language} />
          <div className="guide-links">
            <button
              className="button accent"
              onClick={() => {
                setGuideStep(0);
                setModal("guide");
              }}
            >
              <Icon name="play" size={15} />
              {t("interactiveGuide")}
            </button>
          </div>
          <p className="small muted">{t("localNote")}</p>
          <div className="modal-footer">
            <button className="button accent" onClick={() => setModal(null)}>
              {t("close")}
            </button>
          </div>
        </Modal>
      )}
      {error && (
        <div className="error-banner" role="alert">
          <span>△</span>
          <div>
            <strong>{t("error")}</strong>
            <p>{error}</p>
          </div>
          <button
            className="icon-button"
            onClick={() => setError("")}
            aria-label={t("close")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {selectionWarning && <div className="error-banner selection-warning" role="status">
        <span aria-hidden="true">△</span>
        <div>
          <strong>{t("warnings")}</strong><p>{selectionWarning}</p>
          {selectionWarning === t("ambiguousCanvasTarget") && selectionCandidates.length > 0 && (
            <ul className="change-list" aria-label={t("sourceCandidates")}>
              {selectionCandidates.map(candidate => (
                <li key={candidate.id}>
                  <button className="text-button change-source" onClick={() => {
                    setSelectionWarning("");
                    openSourceFile(candidate.source.file, { line: candidate.source.line, hash: candidate.hash });
                  }}>
                    <span>{candidate.tag}</span> <code>{candidate.source.file}:{candidate.source.line}</code>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button className="icon-button" onClick={() => setSelectionWarning("")} aria-label={t("close")}><Icon name="close" size={16} /></button>
      </div>}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={17} />
          {toast}
        </div>
      )}
      {busy && (
        <div
          className="loading-line"
          role="progressbar"
          aria-label={t("working")}
        />
      )}
    </div>
  );
}

const COLOR_STYLES = { text: "color", fill: "backgroundColor", border: "borderColor" } as const;
