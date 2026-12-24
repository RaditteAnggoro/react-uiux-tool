# React UI/UX Tool

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](package.json)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Local first](https://img.shields.io/badge/local--first-no%20cloud%20account-6C5CE7)](#what-it-does)

A local-first visual editor and UI builder for React. Inspect real JSX/TSX, preview
supported applications, and turn drag-and-drop changes into validated source edits
that stay easy to review with Git.

**Best for:** React teams that want a visual workflow without replacing their
existing codebase with a proprietary page format.

[Bahasa Indonesia](README.id.md) · [English user guide](docs/USER_GUIDE_EN.md) ·
[Panduan Bahasa Indonesia](docs/USER_GUIDE_ID.md) · [Compatibility](COMPATIBILITY_MATRIX.md) ·
[Known limitations](KNOWN_LIMITATIONS.md) · [Benchmarks](BENCHMARKS.md) ·
[License](LICENSE) · [Third-party licenses](THIRD_PARTY_NOTICES.md) ·
[Changelog](CHANGELOG.md) · [Inspiration & credits](INSPIRATION.md) ·
[GitHub](https://github.com/RaditteAnggoro/react-uiux-tool)

Version **0.1.0**, prepared for local testing. The package has not been published to
npm. Source remains ordinary React code;
there is no hidden page schema replacing an existing application.

![Running local Studio with the demo canvas and inspector](docs/screenshots/canvas-inspector.png)

## Report Studio: design and update reports

**Report Studio is a separate workspace on Home** for creating reports or opening an
existing report folder. It works locally with the report files you choose.

![Report Studio launcher with Open existing and Create new](docs/screenshots/report-start.png)

![Report Studio design canvas and properties](docs/screenshots/report-studio.png)

```mermaid
flowchart LR
  Home[Home: Report Studio] --> Start[Open existing or Create new]
  Start --> Folder[Choose report folder]
  Folder --> Open[Pick a report from one list]
  Folder --> New[Pick a template]
  Open --> Design[Design: select, drag and resize]
  New --> Design
  Design --> Palette[Add objects, then change them on the right]
  Palette --> Save[Single Save in place]
  Save --> Check[Preview and check output]
```

**Workspace map** (illustration):

```text
┌─────────────────┬──────────────────────────┬────────────────────┐
│ Layers · Add    │ Design · Code · Preview  │ Selected object    │
│ Files · Data    │                          │ Transform, content │
│ Text / Field    │     Report page          │ Text, appearance   │
│ Box / Line      │     select and drag      │ Layout, advanced   │
└─────────────────┴──────────────────────────┴────────────────────┘
```

**Try it in six steps:**

1. Choose **Report Studio** on Home, then **Open existing report** or **Create new report**.
2. **Open existing report** opens the system folder dialog. After selecting a folder,
   pick a report from the list. For **Create new report**, use **Choose report folder**
   in the sidebar to change the destination, then choose a template. The initial
   location is the last folder you chose or `Documents/React UIUX Reports`.
3. In **Design**, select an object. Use **Add** on the left to add objects by click or
   drag-and-drop, and the panel on the right to change supported values and dimensions.
4. Use **Code** to inspect or edit supported source, and **Preview** to check native
   output with sample data. Save your changes before leaving.
5. For native reports, choose **Save** and optionally export PDF, HTML, CSV, XLSX,
   or DOCX. For `.yrf`, **Save** updates the opened original in place after a
   content-hash conflict check and keeps **no backup**. **Save copy** in Code writes a
   separate `.edited` file instead.
6. Use **Alignment** and **Layers** in the inspector: layers are grouped by band,
   topmost first, and selecting a row edits that object even when it is covered on canvas.

| Format | What you can do | What to check |
| --- | --- | --- |
| Native `.report.json` | Start from 15 templates or a saved design. Edit text, fields, tables, charts, images, Code 128 and QR codes, group and lock objects, link other reports, then preview and export. | Export formats have different limitations; review warnings, rows and totals. |
| WaiReport `.yrf` (experimental) | Open existing files with the whole page in view. Move, align and edit any number of supported objects, with Undo/Redo, then save in place or as a copy. | Save in place keeps no backup; scripted and unsupported objects are protected. Design is approximate and was not compared with WaiReport output. Validate there before business use. |
| CSV, TSV, XLSX, PDF as input | Map columns into sample data. Insert PDF pages as images, or extract simple text as editable objects (experimental). | Sample data stays in the browser tab. Text extraction has no OCR. |
| PDF, HTML, CSV, XLSX, DOCX as output | Export native reports to these formats. | They are output files, not interchangeable editable report designs; fidelity varies. |

See the [step-by-step Report Studio guide](docs/USER_GUIDE_EN.md#14-report-studio-create-and-edit-reports),
[format capabilities](docs/REPORT_STUDIO_FILE_FORMATS.md), [known limitations](KNOWN_LIMITATIONS.md),
and the [release and recovery checklist](docs/REPORT_STUDIO_RELEASE_CHECKLIST.md).

## What it does

Two workspaces ship today: the React project editor described here and
[Report Studio](#report-studio-design-and-update-reports).

**The canvas shows what Save writes.** Dragging, nudging or aligning an object applies
real margins in the open page, measures the result, and saves those values. A component
that ignores its position returns to its place with a warning.

- Opens a React project without running it, then explains what was found.
- Shows real screens and reusable components after one explicit Start local preview click.
- Renders Desktop at 1280 px and scales it to fit. Tablet, mobile and panel widths are
  available, and zoom does not change the layout.
- Opens up to three page/component tabs. Switching tabs keeps drafts, selection,
  inspector, zoom and scroll position.
- Selects logical compound controls (`Form.Field`, date/range). Cmd/Ctrl+click,
  Shift+click or a marquee selects several objects, and up to 100 move in one step.
- Adds, copies, moves, aligns, edits, and deletes supported visual objects.
- Applies ready-made styles (Heading, Body text, Muted, Accent, Card, Danger) from
  **Preset** in the right panel to the selected objects. They go to the draft like other edits.
- Collects changes in a draft with Undo/Redo and crash recovery, then saves them to
  normal JSX/TSX. Edits made elsewhere on separate lines are kept; overlaps show a conflict.
- Tries component states with Boards: literal props, Storybook args and local providers.
- Keeps business screens in **Files** and offers only reusable visual items in **Add**.
- Works locally with no cloud sign-in or automatic Git push.

```mermaid
flowchart LR
  A[Open project] --> B[Read the report]
  B --> C[Start local preview]
  C --> D[Select or add an object]
  D --> E[Edit, move, align, or delete]
  E --> F[Source is checked and saved]
  F --> G[Review and test with Git]
```

## Requirements and quick start

Node.js 24 is recommended; the package requires Node `>=22.12.0`. Use a current desktop
browser. No Docker, Electron, database, cloud account, or paid API is needed.

CI runs on Linux, Windows and macOS: unit tests and build on Node 22 and 24, and the
Chromium browser journeys on Node 24. Manual use is recorded on macOS and Windows.
Other browsers and ChromeOS are not covered.

```bash
cd /path/to/react-uiux-tool
npm install
npm run build
npm start
```

Open the `http://127.0.0.1:<port>` URL printed in the terminal. Stop Studio and its
managed preview with **Ctrl+C**. Closing a browser tab does not stop Node.
For source development, use `npm run dev` instead of `npm start`.

Keep this folder outside cloud-synced locations such as iCloud Drive. On macOS, iCloud can
move `node_modules` and `.git` files off the disk, which makes builds and Git commands fail.

```bash
# Read-only project report; does not start the target application
node dist/cli.js analyze ./fixtures/demo --json
# Open a chosen project in Studio
node dist/cli.js open /absolute/path/to/react-project
# Open the project creation wizard
node dist/cli.js new
# Choose the port and print the URL without opening a browser
node dist/cli.js --port 4173 --no-open
node dist/cli.js --help
```

## Try the draft editing workflow

1. Choose English or Bahasa Indonesia, then open a trusted existing React project.
2. Review the project report and explicitly start the local preview.
3. Select a fixed element in Design mode. Change its text, size or colour on the right and
   press Enter. The change is a draft; the source file is unchanged until you choose **Save**.
4. Select a container on the canvas or in **Layers**, then add a reusable component or basic
   visual element from **Add**. You can also drag it directly onto the picture.
5. Drag selected objects, use the alignment icons, or press an arrow key for 1 px
   (Command/Ctrl+Arrow for 8 px). Delete/Backspace removes an object.
   Command/Ctrl+Z undoes a draft change; add Shift, or press Command/Ctrl+Y, to redo.
6. The canvas follows the draft. Choose **Save** to write the source, or
   **⋯ → Discard Draft** to cancel. In a real project, review the resulting files
   through Git before pushing.

## New and existing projects

**New Project** creates a Vite React or Next.js App Router TypeScript application in a chosen empty
folder. Templates: Blank, Business Dashboard, Data Entry/Form, and Operations Console.
Styling: plain CSS, CSS Modules, or Tailwind v4. Review the file/dependency plan first.
Creation writes files only; run `npm install` and `npm run dev` yourself when ready.

**Open Existing Project** accepts a native directory picker where available, or an
absolute path. The first analysis is read-only: framework/routes, source elements,
component and import evidence, literal props, behavior, styling, editability, Git
state, scan coverage, and limitations. Analysis never executes application code.

Clicking **Start local preview** is the single approval action; there is no second modal.
The preview supports conventional Vite/React applications with
an `index.html` entry. It adds source metadata in memory, without editing the project.
It deliberately bypasses target scripts and dynamic Vite/PostCSS configuration, so
**Tailwind and PostCSS styles are missing from the canvas**; a notice says so. Run the
project's own dev server to check them.
Common tsconfig/jsconfig and literal Vite/Webpack aliases are read statically;
selecting a discovered component opens a separate Design view and finds direct
local context providers used through hooks. Dynamic aliases, custom plugins, nested
runtime setup, assets, or environment variables may still need manual setup.
**Start Next.js runtime** runs the installed project's dev server on loopback.
The runtime loads saved source, so drafts appear there after Save. It accepts concrete
paths for dynamic routes and can show the route's source alongside the page.
Visual source selection and draft overlays use the Vite adapter. See the
[matrix](COMPATIBILITY_MATRIX.md).

## Editing boundaries

- Supported fixed text, props, classes, and inline styles produce small source
  changes. Basic element insertion can set checked values and reference an
  existing in-scope event function; it never invents handler business logic. Hooks
  and unrelated comments/imports stay source-owned.
- Supported fixed structures allow insertion, movement, alignment, and removal, with
  keyboard alternatives. Dynamic, repeated, or unclear objects are
  locked rather than rewritten speculatively. Conditional objects accept text and simple property changes.
- Only reusable visual project components appear in **Add**; business views,
  pages, screens, and routes remain in **Files**. Dragging a reusable component into a
  supported container adds its JSX and import. A selected JSX section can be copied while
  changing a literal `id`, `name`, `fromName`, `toName`, or `*Id` value.
- The right panel derives safe component contracts from TypeScript props and JavaScript
  destructuring defaults. It can add literal string/number/boolean props, constrain
  union values, and bind declared callback events to existing in-scope functions.
  React methods and new handler logic remain source-owned.
- Supported visual edits stage in a non-blocking draft; **Changes** lists the affected
  objects and follows Undo/Redo. **Save** commits the draft with
  analyzed hash/path checks and conflict-aware history; **Save & Build** additionally runs
  the project build. Review the resulting files with Git before pushing; no commit or
  push is automatic.
- A CSS custom property declared once in a top-level `:root` can be changed under
  **Info → Global design token**. This is the exception to the draft: it is written
  when you apply the reviewed diff.
- Turn on **Interact** above the canvas to open a menu or switch a tab of your application,
  then edit what it shows. A screen can also be opened from **Files**.

![Reusable project components and friendly visual elements](docs/screenshots/component-palette.png)

## Product tour

| Start and learn | Check before running |
| --- | --- |
| ![Home and User Guide](docs/screenshots/home.png) | ![Project check](docs/screenshots/analysis.png) |
| **Interactive guide** | **Visual editing** |
| ![Interactive guide](docs/screenshots/user-guide.png) | ![Canvas and Inspector](docs/screenshots/canvas-inspector.png) |

| Report launcher | Report editing |
| --- | --- |
| ![Report Studio launcher](docs/screenshots/report-start.png) | ![Report Studio canvas](docs/screenshots/report-studio.png) |

English/Indonesian and light/dark/system settings are available in the header. Studio
theme changes do not rewrite application CSS. All help links open bundled local docs.

## Safety and privacy

The controller binds only to `127.0.0.1` and checks session authorization, Host, and
Origin. Analysis does not run project code or inspect excluded secret files. Preview
executes app source after approval. Isolated component Design redirects fetch/XHR
service requests to an empty local mock; other mount effects and application network
calls are not sandboxed. Preview runs only after an explicit Start local preview click.
Use trusted test projects. There is no telemetry, auto-commit, push, or deployment.
Read [SECURITY.md](SECURITY.md) before changing the local trust model.

## Development and validation

```bash
npm run typecheck
npm test
npm run build
# First-time browser setup, if Chromium is not installed:
npx playwright install chromium
npm run test:e2e
npm run benchmark
# Documentation links, license notices, and regenerated screenshots
npm run docs:check
npm run notices:check
npm run docs:screenshots
```

`src/engine` owns analysis and source patches; `src/server` owns the protected local
controller and preview; `src/templates` generates files-only starters; `studio/src`
contains React UI and catalogs; `fixtures/demo` provides a local teaching project.
See the [testing guide](docs/TESTING.md), [compatibility matrix](COMPATIBILITY_MATRIX.md)
for current evidence, and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for
earlier milestones.

## Roadmap

Planned work, not shipped claims:

- One layout engine for report Design, HTML and PDF, with rows that grow and embedded fonts.
- Text editing on the canvas and Command/Ctrl+S in the React editor.
- Preview through the project's own dev server, including Tailwind, with separate approval.
- Tailwind class editing, broader component-library schemas, and visual regression.
- Report rendering from the command line.

The [detailed roadmap](docs/ROADMAP.md) (Indonesian) lists phases and completion criteria.

## Inspiration & Credits

Independent work inspired by [Y[wai] / waiVSCode](https://marketplace.visualstudio.com/items?itemName=corernd.wai-vscode),
[Codux](https://www.codux.com/), [Onlook](https://github.com/onlook-dev/onlook),
[Puck](https://github.com/puckeditor/puck), [Storybook](https://storybook.js.org/),
[React Grab](https://github.com/aidenybai/react-grab), [Craft.js](https://github.com/prevwong/craft.js),
[SculptUI](https://github.com/sculptui/vscode), and [Plasmic](https://github.com/plasmicapp/plasmic).
The design brief also references [ts-morph](https://github.com/dsherret/ts-morph),
[Recast](https://github.com/benjamn/recast), and [dnd-kit](https://github.com/clauderic/dnd-kit).
These projects are not sponsors or affiliates. The detailed
[inspiration record](INSPIRATION.md) explains what was learned and what is not
included. See [NOTICE.md](NOTICE.md) for provenance and the generated
[third-party inventory](THIRD_PARTY_NOTICES.md) for every locked package version and
license. Original implementation: **MIT © 2026 RA**.

### Workspace guides

Use the [English guide](docs/USER_GUIDE_EN.md) or [panduan Indonesia](docs/USER_GUIDE_ID.md) for illustrated React editing, report design, palette, data, saving and troubleshooting. Report Studio supports native reports and experimental `.yrf` editing; see [known limitations](KNOWN_LIMITATIONS.md) before relying on vendor output.
