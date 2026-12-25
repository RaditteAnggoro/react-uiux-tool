# React UI/UX Tool

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](package.json)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Local first](https://img.shields.io/badge/local--first-no%20cloud%20account-6C5CE7)](#safety-and-privacy)

A visual editor for React screens and printable reports that runs on your own computer. Click,
drag and type on the page; the result is saved to your normal JSX/TSX or report file, ready to
review with Git.

[Bahasa Indonesia](README.id.md) · [User guide](docs/USER_GUIDE_EN.md) ·
[Compatibility](COMPATIBILITY_MATRIX.md) · [Known limitations](KNOWN_LIMITATIONS.md) ·
[Changelog](CHANGELOG.md)

![React editor with the demo project, a selected button and its properties](docs/screenshots/canvas-inspector.png)

| Editor | Opens | Saves to |
| --- | --- | --- |
| [React editor](#react-editor) | An existing React project, or a new one from a template | The project's own JSX/TSX |
| [Report Studio](#report-studio) | `.report.json`, or one of 15 templates | `.report.json`, with export to PDF, HTML, CSV, XLSX and DOCX |
| [`.yrf` editor](#waireport-yrf-files-experimental) (experimental) | Existing WaiReport `.yrf` files | The same `.yrf` file, or a copy |

Version **0.1.0**, for local testing. The package is not on npm yet.

## Quick start

You need Node.js `>=22.12.0` (24 is recommended) and a current desktop browser. Docker, a
database, a cloud account and paid APIs are not needed.

```bash
git clone https://github.com/RaditteAnggoro/react-uiux-tool.git
cd react-uiux-tool
npm install
npm run build
npm start
```

Open the `http://127.0.0.1:<port>` address printed in the terminal. Stop with **Ctrl+C**; closing
the browser tab does not stop it.

Keep this folder outside cloud-synced locations such as iCloud Drive. On macOS, iCloud can move
`node_modules` and `.git` files off the disk, which makes builds and Git commands fail.

![Home with New Project, Open Existing Project and Report Studio](docs/screenshots/home.png)

To try it without your own project, choose **Open Existing Project** and open `fixtures/demo`.

<details>
<summary>Command-line options</summary>

```bash
# Read-only project check; does not start the application
node dist/cli.js analyze ./fixtures/demo --json
# Open a project
node dist/cli.js open /absolute/path/to/react-project
# Open the New Project wizard
node dist/cli.js new
# Choose the port and print the address without opening a browser
node dist/cli.js --port 4173 --no-open
node dist/cli.js --help
```

</details>

## The same way of working in every editor

The three editors share their layout: **Layers**, **Add** and **Files** on the left, tools beside
the canvas, properties and palettes on the right.

| Action | How |
| --- | --- |
| Select several objects | Shift+click, Ctrl/Command+click, or draw a box |
| Move and resize | Drag; alignment lines appear near other objects. Hold Alt to drag without snapping |
| Edit text on the page | Double-click |
| Copy, paste, duplicate, delete, change order | Right-click menu or the usual shortcuts |
| Undo and save | Ctrl/Command+Z and Ctrl/Command+S |
| Move the canvas and zoom | Hold Space and drag; Ctrl/Command+scroll |
| Change colors | **Color** and **Swatches** palettes, or the eyedropper where the browser supports it |

The guide has the [full shortcut list](docs/USER_GUIDE_EN.md#11-shortcuts-and-accessibility) and the
[differences between the editors](docs/USER_GUIDE_EN.md#tools-and-palettes).

![Two selected cards with the right-click menu open](docs/screenshots/canvas-actions.png)

## React editor

```mermaid
flowchart LR
  A[Open project] --> B[Read the project check]
  B --> C[Start local preview]
  C --> D[Edit on the canvas]
  D --> E[Save to JSX/TSX]
  E --> F[Review with Git]
```

- **Check first.** Opening a project only reads it. The [project check](docs/screenshots/analysis.png)
  lists the framework, routes, components and what can be edited. The application runs after you
  click **Start local preview**.
- **Work in a draft.** Edits stay in a draft with Undo/Redo and recovery until you choose **Save**.
  Edits made elsewhere on separate lines are kept; overlapping ones are shown as a conflict.
- **See what is saved.** Moving or aligning an object applies real margins to the open page. A
  component that ignores its position goes back to its place with a warning.
- **Add objects.** **Add** offers basic elements and the reusable components of your project.
- **Use project colors.** **Swatches** lists the CSS variables of the project, and the object keeps
  the reference, for example `var(--brand)`.
- **Open several views.** Up to three pages or components stay open in tabs, at desktop, tablet or
  mobile width. Boards show a component in different states.
- **Start a project.** **New Project** writes a Vite React or Next.js App Router application in
  TypeScript: Blank, Business Dashboard, Data Entry/Form or Operations Console, with plain CSS, CSS
  Modules or Tailwind v4. You run `npm install` yourself.

| Add components | Use project colors |
| --- | --- |
| ![Add panel with basic elements and project components](docs/screenshots/component-palette.png) | ![Swatches palette with the color variables of the project](docs/screenshots/color-swatches.png) |

**Good to know**

- Tailwind and PostCSS styles are missing from the canvas, because the preview does not run the
  project's own Vite and PostCSS configuration. A notice says so.
- The visual canvas works with Vite and similar React projects that have an `index.html`. A Next.js
  project can be checked, and **Start Next.js runtime** shows its saved source.
- Repeated or generated JSX is locked, with the reason shown. Hooks and event logic stay in code.
- To open a menu or switch a tab inside a screen, open that screen from **Files** and turn on
  **Interact** above the canvas.
- **Info → Global design token** is the one edit outside the draft: it is written when you apply the
  reviewed diff.

## Report Studio

Report Studio designs invoices, statements, letters and other printable pages. It is a separate
choice on Home and works in a folder that you pick.

![Report Studio with an invoice template and a selected title](docs/screenshots/report-studio.png)

- Place text, fields, tables, charts, images, lines, Code 128 barcodes and QR codes, with sizes in
  millimetres. Drop or paste pictures on the page, and add page numbers and signature columns.
- Print a signature or logo from the data, a DRAFT or COPY watermark, the print date, and an amount in
  Indonesian words. Charts take typed values or rows of your data.
- Load CSV, TSV or XLSX as sample data and check the result in **Preview**. The sample data stays in
  the browser tab.
- Insert PDF pages as images, or take simple text from a PDF as editable objects (experimental,
  without OCR).
- Group and lock objects, link other reports, save named **Styles**, and keep **Reusable pieces**
  for the next report.
- Export to PDF, HTML, CSV, XLSX and DOCX. Each format has its own limits, so check the warnings,
  rows and totals.

### Text around objects

Text can go around an image, box, chart or barcode: square, top and bottom, tight or through, or the
object can sit in front of or behind the text. **Follow the image** makes the outline from a
transparent picture, and you can drag its points. Design, preview, HTML and PDF break the lines at
the same words.

![Article text that follows the outline of a balloon](docs/screenshots/report-text-wrap.png)

The React editor has most of these choices too and writes them as CSS. See
[which choice works where](docs/USER_GUIDE_EN.md#text-around-an-object).

### WaiReport `.yrf` files (experimental)

Open an existing `.yrf` file, see the whole page, and move, align or edit the supported objects.
Scripted and unsupported objects are protected.

![A sample delivery note in the .yrf editor](docs/screenshots/report-yrf.png)

**Save** changes the opened file after a conflict check and makes **no backup**. **Save copy** in
Code writes a separate `.edited` file. The design view is approximate and was not compared with
WaiReport output, so check the file there before business use.

More: [Report Studio step by step](docs/USER_GUIDE_EN.md#14-report-studio-create-and-edit-reports) ·
[format capabilities](docs/REPORT_STUDIO_FILE_FORMATS.md) ·
[release and recovery checklist](docs/REPORT_STUDIO_RELEASE_CHECKLIST.md)

## Safety and privacy

- The local server listens only on `127.0.0.1` and checks the session, Host and Origin.
- There is no telemetry, automatic commit, push or deployment. Your files stay on your computer.
- Before saving, the tool checks that the file has not changed since it was read.
- The preview runs your application code after your click. Network calls and other effects of that
  code are not sandboxed, so open only projects you trust.

Read [SECURITY.md](SECURITY.md) before changing how this works.

## Tested on

CI runs unit tests and the build on Linux, Windows and macOS with Node 22 and 24, and the Chromium
browser tests with Node 24. Manual use is recorded on macOS and Windows. Other browsers and ChromeOS
are not covered. The [compatibility matrix](COMPATIBILITY_MATRIX.md) shows what was checked for each
framework and library.

## Documentation

| Topic | Read |
| --- | --- |
| Using the application | [User guide](docs/USER_GUIDE_EN.md) · [Panduan Bahasa Indonesia](docs/USER_GUIDE_ID.md) |
| What works and what does not | [Compatibility](COMPATIBILITY_MATRIX.md) · [Known limitations](KNOWN_LIMITATIONS.md) · [Benchmarks](BENCHMARKS.md) |
| Development | [Testing guide](docs/TESTING.md) · [Implementation status](IMPLEMENTATION_STATUS.md) · [Security](SECURITY.md) |
| Licenses | [MIT license](LICENSE) · [Third-party licenses](THIRD_PARTY_NOTICES.md) · [Notice](NOTICE.md) |

The application itself is in English and Indonesian, with a light and a dark theme, and Home has an
[interactive guide](docs/screenshots/user-guide.png).

## Development

```bash
npm run dev               # Run from source
npm run typecheck
npm test
npm run build
npx playwright install chromium   # First time only
npm run test:e2e
npm run benchmark
npm run docs:check        # Documentation links
npm run notices:check     # Third-party licenses
npm run docs:screenshots  # Take the pictures in this README again
```

| Folder | Contents |
| --- | --- |
| `src/engine` | Project analysis and source edits |
| `src/reports` | Report layout, templates and export |
| `src/server` | Local server and preview |
| `src/templates` | New Project templates |
| `studio/src` | The application interface and its texts |
| `fixtures/demo` | The demo project in the pictures |

## Roadmap

Planned, not available yet:

- Report table rows that grow with their content, and embedded fonts.
- Preview through the project's own dev server, including Tailwind, with separate approval.
- Tailwind class editing and support for more component libraries.
- Report rendering from the command line.

The [detailed roadmap](docs/ROADMAP.md) is in Indonesian.

## Inspiration and credits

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
