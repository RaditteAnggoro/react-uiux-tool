# Compatibility matrix — 0.1.0

Evidence below concerns the tested fixture/pattern only. It is not a guarantee for
all projects using the same framework or library. Development host: macOS, Node
24.22.1 for the earlier generator baseline. Windows Node 24.0.0 was exercised for
the November 26 follow-up. CI covers Linux, Windows and macOS. Tool versions: React/React DOM 19.3.1, Vite 8.3.5, TypeScript 5.9.3.

| Target / pattern                                    | Status                     | Exercised evidence / boundary                                                                                                                           |
| --------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vite React TS demo                                  | Tested build               | `fixtures/demo` TypeScript check and Vite production build passed                                                                                       |
| Blank, Dashboard, Form, Operations + plain CSS      | Tested build               | All four generated starters typechecked and production-built                                                                                            |
| Blank, Dashboard, Form, Operations + CSS Modules    | Tested build               | All four generated starters typechecked and production-built                                                                                            |
| Form + Tailwind v4                                  | Tested install/build       | Fresh isolated `npm install --ignore-scripts`, `tsc`, Vite production build passed                                                                      |
| Other template + Tailwind v4                        | Partial                    | All emitted TSX parses; shared plugin config tested with Form; separate builds not recorded                                                             |
| Tailwind in internal instrumented preview           | Limited                    | Project plugin config is bypassed; standalone project dev/build is the fidelity check                                                                   |
| Literal static DOM text/props/classes/styles        | Tested subset              | Draft engine and browser fixture; operation-level validation applies, and preview refresh is explicit                                                                     |
| Static primitive structure                          | Tested subset              | Reorder/insert/remove and invalid-nesting engine tests passed; insertion may append beside expression children without rewriting them; repeated or conditional targets remain restricted |
| Compound component and tab insertion                 | Tested subset              | Reuses unique observed direct wrapper patterns, rejects ambiguous or unsupported wrappers and tab containers; arbitrary component contracts remain unverified |
| Inserted literal props / existing event function    | Tested subset              | Exact string/number/boolean values and safe events are staged before Save; missing/unsafe handlers and props are rejected                                       |
| JSX insertion formatting                            | Tested subset              | Multiline fixture reuses child indentation and CRLF; one-line source retains minimal insertion; arbitrary formatting remains unverified |
| Project component prop/event contracts              | Tested subset              | TS property/union declarations and JS destructuring drive literal controls; declared unknown JS props accept explicit primitives without runtime type proof; callbacks bind to existing owner functions |
| Wrapped component contracts                        | Tested subset              | Static `memo`/`forwardRef` chains expose destructured public prop names, including renamed callbacks; arbitrary HOCs remain unverified |
| Project palette insertion and styles                | Tested subset              | Component CSS modules retained in browser fixture; known missing required TypeScript props rejected; JavaScript/complex contracts and arbitrary styling remain incomplete |
| Named event bindings                                | Tested subset              | Fixture coverage adds, changes, removes, and undoes named bindings; inline expressions remain source-owned and business behavior is not inferred          |
| Conditional JSX (`&&`, `? :`)                       | Tested subset              | Literal text and simple literal props are editable; condition, position, style, events and structure stay in code; engine and browser tests passed     |
| `.map()`, callbacks, spread/dynamic ownership       | Inspect/read-only          | Demo and engine fixtures expose reasons; no single-row rewrite promise                                                                                  |
| Reusable local project components                   | Tested subset              | Components filters out business views/pages/screens/routes and nonvisual modules; drag stages JSX and relative imports; default/named and memo/forwardRef-wrapped exports supported |
| Selection, move, align, delete, and Undo             | Tested subset              | Static elements with event bindings can be deleted and undone, several from one source file in one step; palette drops use the editable container under the pointer; ambiguous repeated component instances require exact source-tree selection; runtime identity and all project layouts remain unverified |
| Canvas position equals saved position | Tested subset | Browser fixture moves, nudges and aligns objects whose margins come from CSS, `rem`, `auto` and flex, then compares the page before and after Save within 1 px. Up to 100 objects per step. Measured at the chosen canvas width; components that ignore `style` return with a warning. |
| Canvas widths | Tested subset | Desktop 1280, tablet 768 and mobile 390 px render at their real width and scale to fit; device APIs are not emulated. |
| Page tabs | Tested subset | Up to three tabs keep draft, selection and scroll position in a synthetic multi-screen project. A fourth screen replaces a clean tab and says which. |
| Existing JSX subtree duplication                    | Tested subset              | Copies without identities or spreads into an eligible container in the same file and scope; one literal identity may be changed for a sibling; multiple identities and ID references are rejected |
| Local context-provider inference                    | Tested subset              | Providers needed by a component, its hooks and local imports are mounted in dependency order; browser fixture and a large private application check passed; dynamic, router and package providers are not promised |
| Isolated Design fetch/XHR service guard             | Tested subset              | Cross-origin, non-GET/HEAD, and `.SVC` requests receive a generic local empty envelope; App preview remains unchanged                            |
| TypeScript/JavaScript config aliases                | Tested subset              | `tsconfig.json`, `jsconfig.json`, local `extends`/project references, `baseUrl`, multiple path targets, exact and terminal `/*` aliases                 |
| Lazy-loaded screen references                       | Tested subset              | Literal `React.lazy(() => import("..."))` and imported `lazy` default-export usages are linked in static fixtures; computed imports and arbitrary factories remain unresolved |
| Vite/Webpack static aliases                         | Tested subset              | Object and array aliases; CommonJS `__dirname`, `import.meta.dirname`, and ESM `fileURLToPath(new URL(...))` forms; config is parsed but never executed |
| Dynamic/computed aliases                            | Inspect/read-only          | Environment-derived, function-generated, regex, escaping, and other unproven aliases are ignored rather than guessed                                    |
| Module path candidates                              | Tested subset              | Relative/aliased `.js/.jsx/.ts/.tsx/.mjs/.cjs/.mts/.cts` and matching `index.*` candidates                                                              |
| Next.js App Router / Pages Router | Runtime and static inspection | Files-only App Router starter. An installed Next CLI can run on loopback after approval. The runtime loads saved source and accepts concrete dynamic paths. Show route source opens its indexed file alongside the running preview. Literal basePath, route groups and optional catch-all are covered by the follow-up fixture. |
| MUI / Ant Design / other component libraries        | Detection only             | Recognition does not provide a full prop schema or safe adapter                                                                                         |
| Existing Storybook CSF                              | Static literal subset      | Local exported component and literal args become isolated presets. Dynamic story execution remains open. |
| Component Boards | Tested subset | JSON and declared string, number, boolean and literal-choice props update on the live isolated component. Saved presets use the current browser tab and can be transferred through a validated versioned JSON file. Up to four eligible local exports can wrap the isolated preview in the chosen order. Board props survive provider changes and a pending tab switch resumes. |
| VS Code source handoff | Browser link | Code mode links to the saved project file and selected line. |
| CSS provenance                                      | Partial                    | Grounded declarations/references; no full computed cascade resolver                                                                                     |
| Global design-token rewrite | Tested subset | Style reviews an exact CSS diff for one unique top-level `:root` declaration. Apply and Undo preserve byte formatting and keep the preview document for self-accepting plain CSS. |
| Visual regression                                   | NOT RUN / unavailable      | No integrated screenshot-difference engine                                                                                                              |
| CI: Linux, Windows, macOS | Tested in CI | Unit tests, type check and build on Node 22 and 24. Chromium browser journeys, including an installed Next.js fixture, on Node 24. One icon-rail check is skipped on macOS CI. |
| macOS Node 24                                       | Development host exercised | Build, generator checks, and local controller workflow run here                                                                                         |
| Windows Node 24 / Chrome | Local development host exercised | Follow-up native application tests, TypeScript checks and Chrome journeys on Windows. |
| Linux | CI only | Not exercised by hand. |
| ChromeOS Linux                                      | Experimental               | No native ChromeOS filesystem integration tested                                                                                                        |

Recorded generator commands are reproducible from exported `templateFiles` and
`createProject` in `src/templates/index.ts`; safety tests live in
`tests/templates.test.ts`. The generated starter builds were run in temporary
directories and cleaned up, without changing a user's existing project.

Review [known limitations](KNOWN_LIMITATIONS.md) before expanding a support claim.

## Report Studio (P1)

| Target / format | Status | Exercised evidence / boundary |
| --- | --- | --- |
| Native `.report.json` create/open/edit/save | Tested subset | Schema validation, deterministic serialize/parse round trip, atomic save with SHA-256 conflict check; unit + API + Playwright coverage |
| Professional templates (blank, invoice, grouped statement, receipt, pre-analysis, approval memo, vehicle collateral) | Tested | Fifteen catalog templates validate; pre-analysis and approval memo add two-level/matrix headers, merged cells, multiple row rules, flowing narrative, page break and signature areas; synthetic data renders with independently checked totals |
| Print-oriented HTML rendering | Tested subset | Escapes text, blocks unsafe image URLs, deterministic output; HTML export is available |
| PDF, HTML, CSV, XLSX, DOCX export | Tested subset | PDF follows paginated layout and rotates objects around their box center. Text, fields and page numbers follow left, center and right alignment, and all 15 templates are checked for overlapping text with synthetic data. It renders charts, crosstabs, JPEG and supported PNG images. Design, HTML and PDF draw a chart from one layout, and unit tests compare the texts in HTML and PDF. Limits on fonts, images and content that exceeds the frame produce warnings. XLSX writes a worksheet per table. DOCX writes the report title and tables. |
| Pictures from data, watermark, print date, amount in words | Tested subset | Unit and Playwright checks cover Design, HTML and PDF. A picture is PNG, JPEG or WebP in base64, and WebP does not print in PDF. The watermark is in HTML and PDF only. Amounts in words are Indonesian, below one quintillion. |
| Code 128 and QR Code | Tested subset | Native Design, HTML and PDF share local geometry checked against the previous encoder. The browser chunk dropped from 928.70 kB to 178.11 kB minified. Printer and scanner evidence remains open. |
| Tabular mapping, PDF and subreports | Tested subset | Map CSV/TSV columns or an XLSX worksheet into sample data. Import PDF pages as images or extract editable left-to-right text, including rotation, experimentally. Copy editable sections or link compatible native reports from the same folder. Literal parameter overrides are isolated per link in preview and PDF. |
| Sample data, grouping and pagination | Tested subset | Editable field and required rules, cross-section grouping, content/position locks, output visibility, image paste with Undo, Chromium touch drag and pen resize simulation, keep-with-next for fixed sections, and 80 mm / A4 landscape pagination. |
| PDF unsupported characters | Tested subset | Warnings count replacement characters in text actually rendered, including bound fields and table rows; PDF supports WinAnsi, including curly quotes, em dash, Euro and ellipsis. |
| Report browsing and entry | Tested subset | Home opens Report Studio. The last chosen folder is restored across server restarts, and `Documents/React UIUX Reports` is the default. Bounded browse lists `.report.json` and `.yrf` (depth 2) with `public/rpt` suggestion. Symlink and excluded paths are skipped. |
| Windows folder selection | Tested browser/API subset | Launcher, cancellation/fallback simulation, saved folder and nested Unicode reports are exercised. The latest candidate still needs evidence for the interactive Explorer dialog, selection and focus return on the target machine. |
| Native table editing and PDF cells | Tested subset | Configure columns, static rows or dataset binding, numeric format, header and border; PDF draws individual cells and warns on estimated text clipping. Complex merged cells and vendor parity are not covered. |
| Native Code tab | Tested subset | Selection jumps to its object by ID and focuses the JSON editor. Validation preserves the last valid report. |
| `.yrf` inspector + experimental writer | Tested subset | Existing scalar object values and supported geometry can be edited; the palette adds objects and static table/form layouts. Save replaces the opened original after a content-hash check. Code Save copy uses the same unique-key and protected-field checks. Design can select explicit pages, grow sections to hold their objects, hide non-printed items, use landscape pages and flag stacked sections beyond the paper height. Groups of objects can be moved and aligned together. Selected format fields are editable. Explicit Code 128/QR values, basic RTF and same-folder .yrf link navigation work in Design. Creation has fidelity warnings. Code reveals the selected object's path. Participating Studio processes coordinate with a sibling lock. Print parity with vendor output is unverified. |

React Design has a Chromium touch regression for canceled and completed moves. Cancellation restores the canvas and only a completed move stages a draft.

React Style includes a basic formatting property selector for supported inline JSX
styles; report presets and automatic list creation are not shared with React or `.yrf`.
Native Report Studio supports cross-section groups. Align uses one section at a time.
PDF rich formatting emits an export warning when detected properties exceed its support.

Native A4 canvas has zoom, visual grid and rulers; the YRF canvas uses a separate raw-unit ruler and zoom. Design aids do not alter report output. Native rectangle fill/border rendering is exercised in HTML and PDF; YRF color output remains vendor-unverified.

Native tested subset: multi-page rows and repeated/optional headings, multi-level headers, body merges in HTML, multiple conditional row rules, dedicated flowing simple narrative, and basic conditional colors for text/fields. Vendor-rendered YRF parity remains unverified.

Seamless UX Phase D slice (13 November 2026): drag gestures are measured—five pointer
moves produce **zero** `/api/draft/edit*` requests and zero `/api/build` requests; pointer-up
produces exactly one draft command and the preview refreshes once. That release used an iframe refresh for draft sync. The current Vite adapter uses React Fast
Refresh for supported isolated JSX component modules. The fixture checks mounted state and the document
identity during Apply and Undo. Other changes can refresh the iframe.

Seamless UX Phase C (13 November 2026): route-based page tabs are capped at three,
activate an existing route instead of duplicating, persist per-tab selection/inspector/zoom,
show an unsaved dot derived from the shared draft file set, evict the least-recently-used
clean tab for a fourth route, and guard closing a dirty tab with Save & close /
Discard & close / Stay. Exit lists all open tabs with dirty/clean state. The draft remains
a single shared ledger (per the spec's allowed shared-workspace option), so Save commits
all draft files; there are no three independent drafts. Playwright injects three routes to
verify the cap, duplicate activation, dirty dot and dirty-close dialog. Boundaries: route
discovery currently comes from the analyzer (Vite projects expose one route), tabs do not
suspend/reload-free switch canvases, and crash recovery is not per-tab.

Group movement: a Playwright fixture with two plain `<button>` objects verifies one drag
applies `marginLeft` to both selected objects in a single draft operation, not only
compound/date/combo controls.

Shared side panels (23 December 2026): React, native reports and `.yrf` use the same panel
frame. The left panel has Layers, Add and Files, plus Data for native reports; the React panel
on the right has Style, Props & events and Info. These replace the Pages/Components views and
the Props, Style, Layout, Events, Data and A11y tabs named in the older entries below. Fields
apply to the whole selection and mark differing values as Mixed. Coverage: Chromium tests at
1024 to 1920 px wide. Supported file formats and source operations are unchanged.

Seamless UX Phase B (13 November 2026): analyzer discovers compound member
components assigned as `Form.Field = ...` (props from destructuring) and resolves usages
to that contract; clicking an inner input/select maps through its component usage to the
nearest compound ancestor, so the inspector shows the logical owner (e.g. `Form.Field`)
with the real source location. Root `<App/>` usages are excluded from remapping so normal
controls still select themselves. The preview selection outline/hover/drag uses the
nearest wrapper containing a label and control where available. Platform hint shows
⌘+click on macOS and Ctrl+click elsewhere; multi-select/group move still uses the shared
draft edit-group path. Playwright covers logical owner selection, outline presence and a
two-group modifier selection. Boundaries: the outline wrapper is a DOM heuristic, not a
source-declared group; compound contract resolution covers statically assigned members,
not arbitrary HOC/dynamic definitions; per-tab drafts and no-reload editing remain open.

Shared canvas interaction (24 December 2026): React, native reports and `.yrf` use one set of
rules for snapping, guides, resize frames, alignment and distribution (`src/canvas/geometry.ts`).
Playwright with real pointer input in Chrome covers Shift+click at every edge followed by a drag at
50%, 100% and 160%, one-frame resize of several objects, Alt and Shift while dragging, selection
boxes, clipboard and duplicate with one undo step, the object menu, in-place text and the drop
place in React. Boundaries: the React canvas was exercised with Vite projects on macOS Chrome;
Safari and Firefox were not checked, and a real trackpad pinch was only simulated as Ctrl+wheel.

Text around objects (24 December 2026): on one fixture with 65 lines around a box, a diamond outline
and a full-width object, every line starts within 0.5 mm in Design, HTML and PDF (Playwright in
Chrome on macOS). Unit tests cover all modes, sides, distances, two objects, text that does not fit
and the checks of the file format. The PDF text of 13 of the 15 templates did not change; in
`preAnalysis` and `approvalMemo` only the paragraphs that ran off the page did. React wrapping was
exercised in one Vite project with a floated element, an SVG outline and a flex child.

Lines, pictures, page numbers and signatures (24 December 2026): unit tests compare the color, thickness,
direction and dashes of native lines in HTML and in the PDF content, and the direction in a new `.yrf`.
Playwright in Chrome covers a drawn vertical line in Design and Preview; pictures from the file chooser, a
simulated drop and a simulated paste; WebP, a PNG over 2 MiB and a JPEG with an EXIF turn; the page number
in a new and an existing footer; and signature blocks in their own and in a given section. The PDF of one
sample was also compared by eye with Design and Preview on macOS, and Chrome printed the lines of an HTML
export with its default settings. Drops from Finder or Explorer and pastes
from other programs were not exercised with the real system clipboard.

Tools and palettes (24 December 2026): Playwright in Chrome covers font, color and alignment of ten
native report objects as one undo step each, a CSS variable written as `var(--name)` to ten React
objects in one step, colors from the file in `.yrf`, drawn boxes and lines, saved styles and pieces,
and the remembered palette order. The screen color picker was tested with a stand-in for the
browser's `EyeDropper`, and is hidden where a browser has none.

Seamless UX Phase A (13 November 2026): React Studio now keeps only Pages/Components
navigation and Design/Code modes, starts the controlled Vite preview with one explicit
click (no second approval modal, no Inspect-only destination), and exposes a single
top-right Help. The footer defaults to the Changes view; Scenarios UI is removed from
reach. Undo/Redo are icon controls with Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z shortcuts outside
text fields. Playwright covers the simplified navigation, one-click preview, no-prompt
edits and exit save/discard; one long fixture journey remains timing-sensitive under full
suite load. Not implemented in this increment: max-three menu tabs with per-tab drafts,
logical compound-control grouping (`Form.Field`), and removal of draft-preview reloads.

Editing UX increment (12 November 2026): per-edit browser confirmations for shared
components, delete and event removal were removed at the user's request, so shared edits
apply to every usage without a prompt (undo remains available). Exit with a draft now
offers Save & leave / Discard & leave / Stay; header actions are Save, Save & Build,
icon Undo/Redo and a More menu. Report panels toggle on desktop and resize with persisted
widths. `.yrf` exposes object paint-order controls and labelled text/fill/border colours.
Coverage: Playwright journeys for no-prompt edits, exit choices, panel toggle/resize and
YRF code overwrite.

Recovery/build/YRF increment (12 November 2026): draft state survives a browser reload
through `/api/draft/state` and a best-effort 0600 temp snapshot keyed by project root
(unit-tested round trip; Playwright reload-and-save journey). `Save & Build` commits the
draft and then runs the project's declared `npm run build` through a fixed, shell-free
runner; the build result is reported separately from the save (unit-tested success,
failure and missing-script paths). `.yrf` structural/source edits can overwrite the opened
original in place after a fresh hash check; no backup or sibling copy is written (API tests plus Playwright code-tab journey). Report and `.yrf` panels
support pointer and arrow-key resizing with widths persisted in localStorage (Playwright
resize check). Boundaries: cross-file Save remains best-effort rollback, snapshots are
local temp data, and full React/YRF Layers parity is still absent.

Draft-first React editor increment (12 November 2026): the browser suite was converted
from direct-write expectations to draft commits and is green for the exercised fixtures
(36 studio scenarios plus report scenarios). Draft edits now debounce an explicit preview
overlay refresh, the preview iframe reload is cache-busted, pending refresh timers are
cancelled on Save/Discard, and selection maps survive the refresh. Ctrl/Meta/Shift-click
multi-select and mouse-drag marquee selection (native report canvas and React preview)
select multiple objects; native report style presets and React style presets apply to the
whole selection. Coverage: Playwright and unit tests; repeated component instances still
collapse to one source element, and vendor/OS coverage is unchanged.

Advanced-table and pagination increment: the native inspector supports header matrices, body merges and multiple row rules; `pageBreakBefore` starts a new page, and sections can be renamed and reordered. HTML and PDF use page-relative merge coordinates and keep a merge together when it fits. PDF still simplifies some styling; PDF/XLSX/DOCX warn about advanced-table fidelity. Coverage is limited to synthetic fixtures; no WaiReport comparison exists.

Native images support contain/cover positioning and an editable crop rectangle for embedded assets. The crop replaces the draft image with a PNG and supports Undo/Redo. YRF image rendering remains an approximate local preview.

Native Layers supports selecting, searching and changing object order within one
section as an undoable draft. Synthetic HTML/PDF checks verify drawing in object order;
cross-section and vendor YRF stacking are not verified.

YRF page layout increment: unit tests cover growing sections, sections without height, landscape size,
object visibility and 600 changes in one save. A Playwright journey on a synthetic landscape file covers
page fit, zoom, hidden items, group drag with a negative position, and aligning 45 objects.
Vendor output remains uncompared.

YRF in-place Save supports bounded caption/geometry patches with hash-conflict detection
and no backup. Structural and raw source changes use the same in-place Save path.

Native report parameter definitions can be edited, with defaults and sample overrides resolved for field bindings and expressions in HTML/PDF. Missing required values and incorrect types generate warnings, not blocks; parameter support across other formats is not verified.


## Release readiness — 13 November 2026

Local/dev scope assessed on commit `a35d997` + uncommitted seamless-UX changes.
Evidence: 205 unit tests, 112 Playwright tests, 109 docs links, 80 notices. Decision:
ready for the assessed local/dev scope, **not** for a public release (Windows untested,
large-project performance unmeasured, route discovery limited, draft preview still
reloads, shared draft ledger). See `docs/RELEASE_READINESS_2026-11-13.md`.


## Seamless UX polish — 13 November 2026

- Header draft/recovered badges removed; draft state is exposed by the fingerprint
  `data-draft-count` for tests and by the footer **Changes** tab.
- Changes list shows object type + action + file for draft edits (no heavy diff required).
- Logical grouping extended to date/range component owners; clicking inner input or
  calendar trigger selects the owner.
- Drag moves keep the local transform and skip the preview refresh; structural edits still
  refresh. Resize/nudge and HMR-based zero-reload remain unverified.
- Code mode loads the selected object's file and scrolls to its line.
- Console persists warnings/errors per project in localStorage (bounded) and shows popup
  errors as `[error]` entries.
