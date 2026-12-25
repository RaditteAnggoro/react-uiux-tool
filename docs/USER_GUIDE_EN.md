# React UI/UX Tool — User Guide

Version 0.1.0 · local test edition · [Bahasa Indonesia](USER_GUIDE_ID.md) · [README](../README.md) · [GitHub](https://github.com/RaditteAnggoro/react-uiux-tool)

This guide describes the available local workflow. Features marked unavailable do
not mean every React application can be edited safely.

![Home from the running application](screenshots/home.png)

## Guide map

This is the main reference for installation, project checks, visual
editing, safety, troubleshooting, and Git review. Use the in-application **?** button
for the same workflow as an interactive tour.

- [Install and run](#1-install-start-and-stop)
- [Understand the screen](#2-first-launch-and-screen-map)
- [Open and analyze a project](#5-open-an-existing-project-and-read-analysis)
- [Select and edit visually](#6-select-elements-use-modes-and-open-source)
- [Add, copy, move, align, and delete](#9-fixed-structure-and-keyboard-alternatives)
- [Undo and review with Git](#10-save-git-review-and-undo)
- [Keyboard shortcuts for React, reports and `.yrf`](#11-shortcuts-and-accessibility)
- [Troubleshoot safely](#12-troubleshooting-and-privacy)
- [Create and edit reports](#14-report-studio-create-and-edit-reports)
- [Practice report drag and drop](#add-move-and-resize-objects)
- [Data, parameters, repeating rows, and totals](#data-parameters-repeating-rows-and-totals)

## 1. Install, start, and stop

Use Node.js 24, a terminal, and a desktop browser. The declared minimum is 22.12.0;
CI runs on Linux, Windows and macOS with Chromium. ChromeOS Linux
is experimental. No cloud account, Docker, Electron, database, or paid API is needed.

```bash
# From the react-uiux-tool repository
npm install
npm run build
npm start
```

Open the printed `http://127.0.0.1:<port>` URL. A random free loopback port avoids
conflicts. For development use `npm run dev`. To stop, press **Ctrl+C** in that
terminal; Studio also stops its managed preview. Closing the browser tab is not a
process stop. Avoid running multiple target servers on a low-memory laptop.

For a read-only command-line report:

```bash
node dist/cli.js analyze /absolute/path/to/project --json
node dist/cli.js open /absolute/path/to/project
node dist/cli.js --help
```

## 2. First launch and screen map

Open **Change history** from the home header to see recorded
commit dates, times and changes. Entries are Git commit times except where marked
as preparation time; actual deployment or installation times are not tracked.
Release notes are maintained in the application.

Choose **English** or **Bahasa Indonesia** on first use. The header language control
works without restarting and does not translate project content. Choose light,
dark, or system theme; this affects only Studio.

| Area | Purpose |
| --- | --- |
| Home | Front User Guide, New Project, Open Existing Project, recent projects |
| Project Check | What was found, scan coverage, readiness, editing status, warnings |
| Left panel | Tabs **Layers**, **Add** and **Files** |
| Canvas | Approved real preview, Design/Code, viewport width, zoom |
| Right panel | Tabs **Style**, **Props & events** and **Info** |
| Bottom panel | Analysis, Problems, Changes, Console |
| Source workflow | Draft-first: edits stay in memory; **Save** writes conflict-checked source; **Save & Build** runs the project build; **Changes** lists changed objects; Git review before push |

Press **Tab** after a click on the canvas to hide or show both side panels. The header buttons
fold one side. Panel separators support dragging and keyboard arrows. Inspection remains useful
at smaller widths, but this is a desktop editor, not a full mobile design app.
Use the **?** control for local guides and About/version information.
The User Guide card appears before all project actions so scope, direct-write behavior,
preview risk, drag/drop, properties, events, and limitations can be read first.

![Interactive in-application guide](screenshots/user-guide.png)

## 3. Quick start

Choose **Open Existing Project** and select a trusted React project. Read the project
report before starting its local preview; this first check does not execute project
scripts. In Studio, open a component in **Files**, select a fixed JSX object on the canvas or in **Layers**, and use
the supported controls in the right panel. Changes collect in a draft and
reach that project when you choose **Save**, so use a disposable branch or fixture when learning and review with Git before push.

```mermaid
flowchart LR
  A[Open trusted project] --> B[Read-only analysis]
  B --> C{Start preview?}
  C -- Start local preview (one click) --> E[Design preview]
  E --> D[Open up to three page tabs]
  D --> F[Select a logical object or group]
  F --> G[Edit props, events, layout, or structure in the draft]
  G --> H[Save or Save & Build]
  H --> I[Undo/Redo if needed]
  H --> J[Review and test with Git]
```

```mermaid
flowchart TB
  UI[Browser Studio] <-- protected localhost session --> Controller[Node controller on 127.0.0.1]
  Controller --> Analyzer[Static JSX/TSX analyzer]
  Controller --> Patch[Conflict-checked source patches]
  Controller --> Preview[Approved instrumented Vite preview]
  Analyzer --> Project[Selected React project]
  Patch --> Project
  Preview --> Project
```

## 4. Create a new project

1. Choose **New Project**.
2. Enter an absolute parent directory or use **Browse**. The parent must exist and
   be writable. A folder picker is an OS bridge, not unrestricted browser access.
3. Enter a folder name. Check the full target path. Spaces/Unicode are supported;
   path separators, reserved device names, and unsafe names are rejected.
4. Choose **Vite React** or **Next.js App Router**, then select Blank, Business
   Dashboard, Data Entry/Form, or Operations Console.
5. Choose plain CSS, CSS Modules, or Tailwind v4. The Tailwind starter includes its
   setup and dependencies for the selected framework.
6. Review files, dependencies, and commands. Choose **Create files only**.

Creation does not run `npm install`, a lifecycle script, or a development command.
When ready, open the generated folder in a terminal and run:

```bash
npm install
npm run dev
# In a separate check, or after stopping the server:
npm run build
```

Existing nonempty folders, files, and symlink destinations are rejected. If a
creation attempt fails, choose an empty destination and retry; never delete useful
source to make the wizard proceed.

![New Project wizard](screenshots/new-project.png)

## 5. Open an existing project and read analysis

Choose **Open Existing Project**, then select the root containing `package.json`.
For monorepos, select the relevant application package. The initial scan does not
run package scripts, import project config, install dependencies, or modify files.

Read framework/router, discovered routes/components, literal props, behavior,
styling, source locations, Git state, readiness, warnings, and inspected/skipped
coverage. Counts are detected evidence, not proof of complete whole-program impact.
Choose **Inspect Only** to continue without execution, or approve **Start Preview**.

| State | Meaning |
| --- | --- |
| Editable | This operation has a supported source representation |
| Limited | Some properties/operations can be edited; others remain source-owned |
| Read-only | Inspection works, but a safe rewrite is unavailable |
| Unresolved | Source ownership cannot be established sufficiently |
| Error | Parsing/analysis failed; review the reported cause |

Vite/React with conventional `index.html` is supported by the Design preview.
The preview uses Vite in memory and does not run target scripts/configuration. It may
not reproduce custom plugins, SSR, environment injection, or dynamic aliases.
Selecting a discovered component opens it in a separate Design view. Local context
providers used by the component, its hooks and the components it imports are mounted in
the order they need. Dynamic, router, and package-owned providers have limited coverage.
A popup that opens through a property such as `open` or `isOpen` is shown open. If a component
shows nothing with its current props, set them in **Component boards** above the canvas.
To reach another tab, a menu, or a popup, choose **Interact** above the canvas and click the screen
as its user would. Choose **Interact** again to select and edit what is now shown. It is available for
a component opened in Design, where service calls get an empty answer, and not for the whole-app preview.
In content that appears only under a condition in code (`open && …`), text and simple literal properties
can be edited. The condition, position, style, events, and structure stay in code.
For Next App/Pages, choose **Start Next.js runtime** after installing the project's
dependencies. The loopback runtime reads saved source. Open a dynamic route by
entering a concrete path such as `/products/DEMO-01`. **Show route source** reads
its indexed file while the runtime keeps running. Visual source selection and draft
overlays are available in the Vite editor. See [compatibility](../COMPATIBILITY_MATRIX.md).

![Read-only project analysis before preview execution](screenshots/analysis.png)

## 6. Select elements, use modes, and open source

In **Design**, hover shows a thin outline. A click selects: a blue outline and a label with the
object's name mark it, and the object's own colours stay visible. Every other selected object
has a blue outline too. The right panel shows the object's name, file and line; the code button
next to it opens that line in **Code**.

You can also select in **Layers**. The arrow in front of a row opens or closes it, and the name
selects the object. Selecting a component in **Files** opens it in Layers and switches the canvas from the app entry
to that component's isolated design, which lets menu-driven screens be inspected
without logging in. Use **App preview** to return to the normal entry. Elements with
unavailable mapping remain uneditable.

In isolated Design, open **Component boards**, select a literal Storybook preset
or enter props as JSON, then choose **Apply props**. You can name and save a board
for reuse in the same browser tab, or transfer presets with **Import boards** and
**Export boards**. Use **Declared props** for strings, numbers, booleans, and choices.
**Use default** removes that value from the preset. Use **Preview provider** to choose up to four local exported providers
with no required props besides children. Add them in order from outermost to innermost.
To edit a global CSS custom property,
open **Info → Global design token**, choose a unique top-level `:root` declaration,
and review the diff before applying. **Open saved source in VS Code** in Code mode
opens the underlying file at the shown line.

Design intercepts application events; runtime interaction is limited to the controlled
preview. Isolated component Design redirects fetch/XMLHttpRequest service calls to an
empty local response so a menu screen can open without its backend. WebSocket/EventSource
and other actions that run when a page opens can still affect real systems. Use a trusted
development environment for your own applications.

**Code** displays source without editing it. Choose **View source** next to the file name in
the right panel to open that line in Code; ordinary manual editing in VS Code is
always possible. After an external edit, re-analyze. A stale patch cannot be applied.

![Canvas selection and source-aware inspector](screenshots/canvas-inspector.png)

![Reusable component palette and visual primitives](screenshots/component-palette.png)

![Read-only source explanation](screenshots/unsupported.png)

## 7. Pages, tabs and multi-selection

- **Start local preview** is the single approval click. There is no second approval
  dialog; switching tabs or editing the draft does not re-ask.
- Routes open as page tabs, at most **three**. Opening an existing route activates its
  tab; a fourth route evicts a clean tab or asks you to close a dirty one. A dot marks
  unsaved draft changes. Closing a dirty tab offers **Save & close / Discard & close / Stay**.
- Clicking a label, input or icon inside a compound control such as `Form.Field` selects
  the logical owner, not just the inner input. The right panel shows its source path.
- **⌘+click** on macOS or **Ctrl+click** on Windows/Linux adds or removes a logical object
  from the selection. One drag or keyboard nudge of a multi-selection is recorded as a
  single draft step. Align reports an error when the selected geometry cannot be measured.
- Pull one of the eight handles to resize. Several selected objects share one frame and each
  keeps its part of it. The page layout can hold an object at its size; it then returns to it.
- While you drag, pink lines show which edge or centre lines up with a neighbour or with the
  container, and the number is the distance to it. Hold **Alt** to switch that off and **Shift**
  to stay on one axis. A neighbour that the drag itself pushes away is not used as a line.
- Right-click an object, on the canvas or in **Layers**, for the actions that apply to it.
  **Copy** and **Paste** work within one component of one file. A copy is added in the selected
  container and is selected afterwards. An object with one `id` or `name` gets a new value for
  it; several objects with ids have to be duplicated one by one.
- Double-click plain text to edit it on the page. Text that code produces stays in code.
- Drag from an empty part of the page to draw a selection box. It selects the objects it
  fully encloses; an enclosed card counts as one object. A plain click still selects the
  container under the pointer, and dragging a selected container moves it.
- An object controlled by code does not move. Studio says so as soon as you drag it. In a
  mixed selection the other objects move and the controlled one stays.
- A date/range component is one logical unit: clicking its input, text or calendar trigger
  selects the owner rather than a detached inner control.
- **Desktop** renders at 1280 px and is scaled to fit; click the zoom percentage to fit again.
  **Panel width** uses the available space. **Shift+click** also adds objects.
- Dragging a selection updates the canvas immediately and does **not** reload the preview;
  the Change list records the moved objects. Structural edits (insert/remove/text) still
  sync the preview.
- Switching to **Code** with an object selected opens that object's file and scrolls to its
  line. The **Console** keeps warnings/errors, including errors shown as popups.

![Canvas selection and source-aware inspector](screenshots/canvas-inspector.png)

![Reusable component palette and visual primitives](screenshots/component-palette.png)

## 8. Props, styles, events, data, and change range

**Props:** supported literal strings/numbers/booleans and literal child text can be
written directly. For a resolved project component, **Props & events** reads TypeScript
prop declarations and JavaScript destructuring defaults. Literal-union options become
a select control, and a missing optional literal prop can be added to the JSX usage.
Values such as `{customer.name}`, spreads, and controlled bindings stay source-owned.
A control being visible does not bypass engine validation.
Empty supported HTML text elements such as paragraphs can receive their first text
through **Text content**; expressions and other containers still require source review.

**Style:** the tab always has the same order: **Transform** (position, size, move, align),
**Text content**, **Text** (preset, font, size, colour, alignment), **Appearance** (fill,
border, corners), **Layout** and **Structure**. Fields show the values the source sets
directly; **From CSS** means the value comes from a class or stylesheet. A change goes to the
draft when you press Enter or leave the field, and Esc restores the previous value. A colour is
applied once, when the picker closes.

With several objects selected, a field changes all of them, and **Mixed** means their values
differ. **Props & events → Advanced** lists the other CSS properties that can be written.

**Info** shows where a style comes from: inline declarations, classes, CSS variables, or
stylesheet references. Only grounded source is editable. Class declarations and the computed
browser cascade are not interchangeable; full computed cascade resolution is unavailable. A
unique top-level `:root` token can be changed under **Global design token** after you review its
diff. A supported inline style change is explicitly an inline change, not a claim to edit a
global rule; class and stylesheet origins must be edited in their source files.

**Events:** a declared callback prop (or supported native React event) can
be added or replaced with an existing function discovered in the owning component.
The function must already be callable in that source scope. Backend actions, new
handler logic, imperative component methods, hook logic, runtime data, and permission
rules are not automatically rewritten.
To remove a named binding, select the event, choose **Remove event binding**, and
confirm. The binding is removed but the function remains. Inline expressions stay
source-owned and cannot be changed using this control.

The tool determines and checks how widely a change will apply before saving:

| Change range | Boundary |
| --- | --- |
| This instance only | The selected JSX usage in its actual source file |
| Shared implementation | A deliberate shared definition edit |
| Global token | A separate, reviewed change to one unique top-level `:root` declaration |

Review known usages and incomplete indexing caveats. Editing a custom component's
internal DOM can affect all its consumers; inspect the owner first. Studio must
never silently turn an instance request into a token edit.

## 9. Fixed structure and keyboard alternatives

The left panel has three tabs:

- **Files** has the project's folders, source files and React components, with a search field.
  Click a component to open it on the canvas; its objects then appear in Layers.
- **Layers** has the JSX objects of the open component. Select the fixed container where a new
  item should go.
- **Add** has the basic elements first and the reusable visual components of the project below
  them. Business menus under `views`, `pages`, `screens`, and `routes` stay in Files. Providers,
  contexts, hooks, services, stores, and utilities are not offered. Reusable locations such as
  `components`, `ui`, `shared`, `common`, `controls`, `widgets`, and design-system folders are
  preferred.

Open **Add**, then drag an item onto the page. The container under the pointer is
outlined, and a blue line shows whether the item will come before or after the object under the
pointer. If that container is controlled by code, the nearest editable one around it is used, or
the pointer says that nothing can be added there. **Place** under **Element with settings** offers
the same choice without dragging. You can also select a container and drag the item onto the
target card. A project component adds its JSX and relative import directly. Wrapped
`memo(forwardRef(...))` default exports are recognized. The inserted project component
is selected so its props and callback events can be configured immediately. Clicking
an item is the keyboard alternative to dragging.

Basic element cards use recognizable icons and names such as **Container**, **Button**,
**Paragraph**, **Heading**, **Section**, and **Text input**; users do not need to
remember HTML tags. Project component icons distinguish common dates, combos, forms,
tables, inputs, files, alerts, and layout components.

Select an existing JSX subtree and open **Structure** in the **Style** tab to choose a
literal `id`, `name`, `fromName`, `toName`, or `*Id` inside it, then supply the new
value and choose **Duplicate**. The subtree is copied beside the original with that identity changed.

**Element with settings** in the Add tab adds an element together with checked fixed values and
a safe event that references an existing in-scope function. Supported actions go to the draft.
Drag a selected object directly to reposition it. Arrow keys move 1 px and
Ctrl/Command+Arrow moves 8 px. Ctrl/Command-click selects multiple objects; dragging
one selected object moves the group. **Transform** aligns them with
each other, their container or the page, and spreads three or more at equal distances. For one
object these buttons are under **Layout**. Use **Delete selected object**, Delete, or Backspace to remove one or
several eligible fixed objects from the same screen in one step. Command/Ctrl+Z restores the latest edit. **Move Up**
and **Move Down** change source order. The tool never invents handler logic.

Repeated objects, the structure of conditional objects, unclear placement, unsupported nesting, and dynamic
containers are blocked. Private/unresolved components and required prop values are
not guessed. Read the reason and use source editing when an operation is unsupported.

## 10. Save, Git review, and undo

Supported visual actions collect in a draft; **Save** writes them to source. CSS token
changes are the exception: they are written when you apply their review. Before writing,
the engine rechecks the path, analyzed hash, operation, nesting, export, and syntax.
If VS Code or another process changed the file, the write fails rather than overwrite
it. Re-analyze before trying again.

**Undo** (**Command/Ctrl+Z**) and **Redo** (**Command/Ctrl+Shift+Z** or
**Command/Ctrl+Y**) step through the draft until you save or discard it. After Save,
Undo can restore a save that changed a single file, while that file still matches.
No lint, commit, or push is automatic; only **Save & Build** runs the build. Review the changed files
with the project's normal Git workflow and run its own checks before pushing.

## 11. Shortcuts and accessibility

Click the canvas or an object first so the canvas receives the keys. On a Mac, use
**Command** for **Ctrl** and **Option** for **Alt**. The same list is in the application:
**?** → **Keyboard shortcuts** in the React editor, and **Report guide** →
**Keyboard shortcuts** in Report Studio.

| Action | React editor | Native report | `.yrf` report |
| --- | --- | --- | --- |
| Add or remove an object from the selection | Shift+Click or Ctrl+Click | Shift+Click or Ctrl+Click | Shift+Click or Ctrl+Click |
| Draw a selection box from an empty area | Selects what it encloses | Selects what it touches | Selects what it touches |
| Select all | Ctrl+A: next to the selection, then one level up | Ctrl+A: the section, then the page | Ctrl+A: the section, then the page |
| Move the selection | Arrow: 1 px | Arrow: 1 mm | Arrow: about 1 mm |
| Move the selection further | Ctrl+Arrow: 8 px | Shift+Arrow: 5 mm | Shift+Arrow: about 5 mm |
| Resize with keys | – | Alt+Arrow: 1 mm; Alt+Shift+Arrow: 5 mm | – |
| Drag without snapping | Alt while dragging | Alt while dragging | Alt while dragging |
| Drag along one axis | Shift while dragging | Shift while dragging | Shift while dragging |
| Edit text on the page | Double-click or Ctrl+E | Double-click or Ctrl+E | Double-click or Ctrl+E |
| Copy, paste, duplicate | Ctrl+C, Ctrl+V, Ctrl+D | Ctrl+C, Ctrl+V, Ctrl+D | Ctrl+C, Ctrl+V, Ctrl+D |
| Group, ungroup | – | Ctrl+G, Ctrl+Shift+G | – |
| Bring to front, send to back | Ctrl+], Ctrl+[: one place later or earlier in source | Ctrl+], Ctrl+[ | Ctrl+], Ctrl+[ |
| Delete | Delete or Backspace | Delete or Backspace | Delete or Backspace |
| Undo | Ctrl+Z | Ctrl+Z | Ctrl+Z |
| Redo | Ctrl+Shift+Z or Ctrl+Y | Ctrl+Shift+Z or Ctrl+Y | Ctrl+Shift+Z or Ctrl+Y |
| Save | Ctrl+S | Ctrl+S | Ctrl+S |
| Move the canvas | Hold Space and drag | Hold Space and drag | Hold Space and drag |
| Zoom | Ctrl+scroll or pinch | Ctrl+scroll or pinch | Ctrl+scroll or pinch |
| Fit the page, 100% | Shift+1, Shift+0 | Shift+1, Shift+0 | Shift+1, Shift+0 |
| Object menu | Right-click | Right-click | Right-click |
| Hide or show the side panels | Tab, after a click on the canvas | Tab, after a click on the canvas | Tab, after a click on the canvas |
| Back to the Select tool | Esc | Esc | Esc |
| Move a palette tab | Alt+Left/Right | Alt+Left/Right | Alt+Left/Right |
| Change a number field | Arrow Up/Down: 1; with Shift: 10 | Arrow Up/Down: 1; with Shift: 10 | Arrow Up/Down: 1; with Shift: 10 |
| Apply or restore a field | Enter or leaving the field; Esc restores | Enter or leaving the field; Esc restores | Enter or leaving the field; Esc restores |
| Find in Code | Ctrl+F; Enter and Shift+Enter move between matches | – | – |
| Cancel a drag | Esc | Esc | Esc |

### Tools and palettes

The **tools** are at the left of the canvas. A drawing tool is used once and then returns to
**Select**.

| Tool | React editor | Native report | `.yrf` report |
| --- | --- | --- | --- |
| Select | Yes | Yes | Yes |
| Text | Click plain text to edit it | Click or drag to add text | Click or drag to add a label |
| Box, line, image | – | Drag to give the size, or click for the usual size. A line follows the longer side of the drag; an image then asks for a file | Drag to give the size, or click for the usual size |
| Move the canvas | Drag | Drag | Drag |
| Pick a color from the screen | Where the browser supports it | Where the browser supports it | Where the browser supports it |

The **palettes** are at the bottom of the right panel. Click a tab to open or fold it, and drag a
tab to change the order. The browser remembers both.

- **Color** changes the text, fill or border of every selected object, by picker, HEX, RGB or a
  recent color. React objects also have **Opacity**. One choice is one step to undo.
- **Swatches** shows colors that are already in use. In React these are the CSS variables of the
  project, and the object keeps the reference, for example `var(--brand)`. In a native report they
  are the colors of the report and the ones you keep with **Keep this color**; in a `.yrf` file,
  the colors used in the file. Report objects get a copy of the color.
- **Styles** (native reports) saves the look of an object under a name and applies it to others.
  The style is stored in the report file.

![Swatches palette with the color variables of a React project](screenshots/color-swatches.png)

In a native report, **Add → Reusable pieces** keeps selected objects for use in any report. They are
stored in this browser only.

### Text around an object

Select an image, box, chart or barcode and open **Text around object** in the right panel.

| Text wrapping | Native report | React editor | `.yrf` report |
| --- | --- | --- | --- |
| In front of / Behind text | Yes | Yes | Yes, through the drawing order |
| Square, Top and bottom | Yes | Yes, except in flex, grid or absolute layouts | – |
| Tight | Yes | For an image | – |
| Through | Yes | – | – |
| In line with text | – | Yes | – |

![Article text that follows the outline of a balloon](screenshots/report-text-wrap.png)

In a native report you can also choose:

- **Text on**: both sides, one side, or the side with more room.
- **Distance to text**, in millimetres.
- **Edit outline** (Tight and Through): drag a point or press **+** to add one. With the keyboard,
  arrows move a point, with Shift in larger steps, and Delete removes it. **Follow the image** makes
  the outline from the visible part of a transparent image.
- **Move with**: the object follows a text in the same section when you move that text.
- **Use for new objects**: new images, boxes and barcodes start with this wrapping in this browser.

Text in Design, preview, HTML and PDF breaks at the same words. When a text no longer fits in its box,
Design marks it and the export gives a warning; make the box higher or the object smaller.

In React, one choice writes several CSS properties and is one step to undo.

These keys work across the application:

- **Esc** closes the active dialog. In the React editor it also clears the selection.
- **Tab/Shift+Tab** moves between controls and inside dialogs. Right after a click on the canvas,
  Tab hides or shows the side panels instead.
- **Arrow keys** resize a focused panel separator and move through the source tree.

While you type in a text field, these keys belong to that field and leave the canvas alone.
Ctrl+S still saves, together with the value you are typing. Use the visible Move/Insert buttons as alternatives to
drag-and-drop. On a Mac, Safari and Chrome also use Command+[ and Command+] for the page
history; Studio takes them over while the canvas has focus, but this was not checked in Safari.

Automatic save and a command palette are not shipped in the React editor.

![Studio dark theme](screenshots/dark.png)

## 12. Troubleshooting and privacy

| Symptom | Next step |
| --- | --- |
| Folder picker unavailable | Paste an absolute path; Linux picker needs `zenity` |
| Project not recognized | Select the application package with `package.json` |
| Non-UTF-8 source warning | The named file is skipped safely; convert it explicitly in an encoding-aware editor if it must be inspected or edited |
| Preview fails or is blank | Check entry path/dependencies, Problems/Console, provider and adapter limits |
| Locked element | Read its source/editability reason; use Code or VS Code |
| Click appears to select nothing | Stay in Design mode and look for the blue outline with the object's name; hover alone has no name |
| Added object should be removed | Select it, then use the bin next to its name in the right panel or Delete/Backspace |
| Command/Ctrl+Z does nothing | Finish the active text field first; after Save, only a single-file save can be undone and external file changes block it |
| A business screen appears in Add | Re-analyze after updating; views/pages/screens/routes belong in Files, while only reusable visual components belong in Add |
| Direct edit rejected | Re-analyze; verify scope, supported type, hash, export, and nesting |
| Application calls backend | Stop preview; use trusted fixtures/test configuration |
| Board requires provider | Choose a compatible local provider under **Preview provider** |
| High memory | Choose a narrower app package and stop unused dev servers |

The service runs locally without telemetry. Recent-project metadata contains local
paths/names/times; it is not an uploaded source cache. Keep `.env`, session tokens,
keys, and private data out of logs and screenshots. See [SECURITY.md](../SECURITY.md).

Visual regression is not implemented; absence of a screenshot comparison is
**NOT RUN**, never evidence of a visual pass. Screenshots included with the repository
are documentation of real running fixtures, not mockup proof of unimplemented flows.

## 13. FAQ and glossary

**Can any React app be edited?** No. Analysis and preview coverage differ, and each
operation is validated. **Does this replace VS Code?** No; normal source remains the
source of truth. **Must I install Storybook?** No. **Can Studio edit backend code or
push to GitHub?** No. GitHub publication remains a separate owner-controlled step.

**Who made this and what inspired it?** React UI/UX Tool is independent work by RA,
licensed under MIT. The About window links to the project's
[license](../LICENSE), [complete locked-package license inventory](../THIRD_PARTY_NOTICES.md),
and [inspiration record](../INSPIRATION.md). Inspiration is credited without claiming
sponsorship, affiliation, endorsement, or copied source.

- **Board:** isolated local component scenario.
- **Canvas:** running preview surface.
- **Layers:** the JSX objects of the open component, or the sections and objects of a report.
- **Right panel (inspector):** settings and evidence of the selected object.
- **Props:** component inputs.
- **Source mapping:** linking rendered elements to JSX file/span.
- **Style provenance:** evidence for the source of a style declaration.
- **Diff:** exact before/after source differences.
- **Scope:** instance, shared implementation, or token intent.
- **Static analysis:** inspecting source without running the project.

Read [known limitations](../KNOWN_LIMITATIONS.md), [implementation status](../IMPLEMENTATION_STATUS.md),
the [project notice](../NOTICE.md), and the [Indonesian guide](USER_GUIDE_ID.md) for
additional context.

## 14. Report Studio: create and edit reports

Think of Report Studio as a worktable: the **folder** stores your work, a **template** is a starting example, and the **canvas** is the page where you arrange objects.

![Simple report workflow](screenshots/report-workflow-en.svg)

### Start from Home

1. Choose **Report Studio** on Home.
2. Choose **Create new report**, then **Choose report folder** to change the destination. To open an existing report, choose **Open existing report** to launch the folder dialog. You can also enter the full path in **Report folder** and select **Use folder**.
3. Choose a template and **Create report**, or select an existing report from the list. Use **Back to home** to leave.

Opening a project does not make every report format editable. `.report.json` is the native report source; an exported PDF is not automatically an editable design file.

### Meet the worktable

| Area | What it does |
| --- | --- |
| Left: **Layers**, **Add**, **Files**, **Data** | Choose sections and objects, add objects, open reports, and enter sample data and parameters. |
| Center: canvas | Select an object; drag it to move, or drag an edge/corner handle to resize. |
| Right: settings of the selected object | Change content, position, size, colors, font, and other supported properties. |
| Top: Design, Code, Preview | Arrange the design, view/edit native JSON, or view output with sample data. |

To add a native object, open **Add** on the left, then click an item or drag it onto an eligible band. Click an object to select it. Drag its edge or corner handles to resize, or enter precise dimensions on the right. Use Undo after a mistake. Snap helps alignment and can be turned off. Not every object or format supports every operation.

### Sample data and repeating rows

1. Enter a JSON object in **Sample data**, or use **Import data (CSV/JSON)**. Select a table bound to the target dataset first; other existing datasets are retained.
2. Check dataset names, columns, and sample rows. For example, a `lines` dataset can contain item rows with `description` and `amount` fields.
3. Bind the table or field to the relevant dataset/column and choose **Preview**. Supported detail/table bands repeat rows; check the row count and totals.
4. Fix invalid JSON before preview or export. Use synthetic examples when trying the feature rather than real customer data.

### Save, use Code, and export

- **Save** stores the `.report.json` source. Apply or discard unapplied Code changes first. Read the Save / Discard / Cancel choice when switching reports.
- **Preview** shows native renderer output with sample data. **Export** generates PDF, HTML, CSV, XLSX, or DOCX; read the warnings before using the result.
- CSV contains table data. XLSX creates a worksheet for each table. PDF draws charts and crosstabs within their frames. PDF uses limited fonts and warns when unsupported characters become `?` or content may be clipped.
- Export does not prove print parity across formats. Review the source and test the output with the intended data and application before using it for business decisions.

### Open an existing `.yrf`

1. Choose **YRF (.yrf)** and select a folder, then choose a file from the list; manual path entry is a fallback.
2. **Design (approximate)** shows the structure and approximate positions. Select an object to inspect its properties. In **Code**, choose **Edit source** to edit a draft and **Save** to validate and write it to the opened original. **Save copy** keeps the original and uses the same script
and vendor object validation. Inspection leaves vendor scripts inactive.
3. Edit supported values and choose **Save**. It updates the opened original in place with a hash conflict check and no backup; structural and source changes use the same path. Creating a new `.yrf` requires acknowledging that output is experimental.

When objects are added or removed, **Preview change** compares the affected bands'
object lists before and after the draft. Vendor rendering remains unverified.
4. Units, print appearance, and created/edited files have not been validated by the vendor renderer. Open the copy in WaiReport with test data and compare totals, barcodes, pagination, and print output before use.

If the folder is missing, choose it again; if a file changed outside the app, reopen it before saving. A preview does not prove that business functions or totals are correct.

### Complete exercise: create a practice invoice

Use fictional data while learning. Button names follow the selected application language.

1. On Home choose **Report Studio**, then **Create new report**. Use **Choose report
   folder** to select a practice folder. If the OS picker fails, enter the path in **Report folder** and
   press **Use folder**. Check the displayed path.
2. Choose the **Invoice / factur** template, a **Style family** such as Corporate
   Navy, and a **File name**, then press **Create report**. The native source is a
   `.report.json` file in the report folder.
3. In **Layers**, a *band* is a section of the page, such as a header, detail,
   or footer; its object names appear underneath. Click a name to select it on the
   canvas. Click an empty part of the paper to show page settings on the right.
4. Change the report title in the top bar. Notice **Unsaved changes** and press
   **Save** when finished.

### Set up the page and position objects

When nothing is selected, the right-hand **Page** panel offers:

| Control | Example and effect |
| --- | --- |
| Page size | Choose A4, A5, Letter, or Legal; A4 is 210 × 297 mm. |
| Orientation | Portrait is upright; Landscape is wide. |
| Margins: top, right, bottom, left | Space between content and paper edge, in mm. Try `10` on each side. |
| Zoom | The slider enlarges the screen view, not the printed page. |
| Snap 1 mm | Rounds drag and resize positions to a 1 mm grid; hold Alt during a gesture to bypass it temporarily. |

Native objects use **X** (distance from the left), **Y** (distance from the top of
its band), **W** (width), and **H** (height), in mm. Select a title and try `X = 10`,
`Y = 2`, `W = 80`, `H = 10`. Make the box tall enough for the font and watch for
overflow warnings. Click empty paper to return to page settings.

### Add, move, and resize objects

1. Open **Layers** on the left and select the destination band, then open **Add**.
2. For drag and drop, press and hold **Add text**, drag it onto that band on the
   paper, and release. The new object is selected. Alternatively click the button
   to add it to the selected band.
3. Select an object on the canvas or in Layers. Drag its center to move it, or
   drag a small edge/corner handle to resize it. Check X/Y/W/H on the right for
   precise values. Drag it onto another section to move it there; an object that does
   not fit returns to its place with a message. Several selected objects keep their
   spacing and stop at the printable width.
4. Try **Add box**, **Add line**, **Add image**, **Page number** and **Signatures** too. Duplicate a selected object
   with the duplicate control if available or `Cmd+D` on Mac / `Ctrl+D` on Windows.
   Use **Remove element** to delete it and Undo to recover a mistake.
5. Change a text object's **Content** on the right; you can also double-click text
   to edit it directly. Enlarge its box if the text is clipped.

For example, drag **Add text** onto the header, enter `PRACTICE INVOICE`, set W to
`80`, H to `10`, font size to `16`, and choose blue. Save and use Preview to check
that the text is legible and positioned correctly. Native canvas interactions do
not imply that the `.yrf` editor supports the same operations.

| Shortcut while the canvas has focus | Action |
| --- | --- |
| Arrow keys | Move the selected objects 1 mm; add Shift for 5 mm. |
| Alt + arrow | Change width/height; add Shift for 5 mm steps. |
| Delete / Backspace | Remove the selected objects. |
| Cmd/Ctrl + Z; Cmd/Ctrl + Shift + Z or Y | Undo; Redo. |
| Cmd/Ctrl + D; Cmd/Ctrl + S | Duplicate; save. |
| Cmd/Ctrl + C, V, A | Copy, paste, select all. |
| Cmd/Ctrl + G; Cmd/Ctrl + Shift + G | Group; ungroup. |
| Cmd/Ctrl + ]; Cmd/Ctrl + [ | Bring to front; send to back. |
| Cmd/Ctrl + E | Start editing an object that supports text editing. |

### Set object values and appearance

Select an object first. Some controls only appear for the relevant object type.

| Property | Try this |
| --- | --- |
| Content / Label | Enter fixed text such as `Customer name`. These controls appear when the object has the relevant property. |
| X, Y, W, H | Enter exact position and size; recheck the layout after changing margins. |
| Font size, Font family, Font weight, Italic | Try size `12`, family `Arial`, weight `700` for bold, and check Italic if desired. Fonts can differ in exports. |
| Color, Background, Align | Choose text/background colors and Left, Center, or Right. Renderers do not necessarily reproduce every style equally. |
| Binding path | On a `field`, enter a data location such as `invoice.customerName`; this reads data rather than fixed text. |
| Expression | On a `field`, the editor suggests `SUM(group.principal)` for a matching group context. Compare the result with a manual calculation. |
| Dataset | On a `table` with available datasets, choose the dataset used for table rows. Columns still depend on the table/template definition. |
| Direction, Line style, Thickness | On a line, choose horizontal or vertical, and solid, dashed or dotted. Design, Preview and PDF show the same line. Use **Rotation** for a slanted line. |
| Page number text | On a page number, `{page}` is the page and `{total}` the number of pages, such as `{page} / {total}`. |
| Choose image, Alt text, Image fit | On an image, choose PNG/JPEG/WebP up to 25 MiB; add a description. `contain` shows the whole image; `cover` fills the box and may crop. |

There are three ways to add a picture:

- Click **Add image** and choose one or more files. They go to the selected band.
- Drop files from your computer on the page. A picture lands at the pointer, or fills the empty image
  frame under it.
- Copy a picture and paste it on the page. After a click on an image, a paste replaces that image.

The picture gets its own size, or as large as the band and the page allow, with its proportions.
Drag **Add image** onto the page for an empty frame, and double-click the frame to choose the file later.
Then set W/H, fit, background and border, and inspect Preview. A file over 2 MiB or 10 million pixels is made smaller, and
WebP and PNG kinds that a PDF cannot print are converted. A CMYK JPEG still shows a PDF warning.
A report holds at most 5 MiB with all its pictures. XLSX/DOCX do not export images. The image is
stored in the report source, so do not put sensitive images into documents you plan to share.

#### A signature or logo that differs per branch

1. Click **Picture from data**. The frame shows the name of its field.
2. In the right panel, type the field, such as `branch.signature`.
3. Click **Choose sample picture** to see a picture in Design. It goes into the sample data, not into
   the report file.

In your own data the field holds a PNG, JPEG or WebP picture as base64, with or without
`data:image/png;base64,` in front. Without a picture nothing is printed there, and the export tells
you how many places stay empty. A PDF cannot print WebP from the data, so use PNG or JPEG there. Empty the field to use one fixed picture again.

#### Watermark

Click **Watermark** to put DRAFT on every page. Click an empty part of the page and open **Watermark** in
the right panel to change the text, direction or color. An empty text removes it. The watermark is in
Preview, HTML and PDF. CSV, XLSX and DOCX leave it out with a warning.

#### Print date and amount in words

- **Print date** prints the day of the export. Choose a short, long or full date with **Date format**.
- **Amount in words** writes an amount in Indonesian, such as "Satu juta lima ratus ribu rupiah".
  Enter the field in **Amount**, such as `invoice.total`, or a formula such as `SUM(lines.amount)`, and
  the word after the number in **Currency word**. A field of a list takes its first row, like any
  other field. For the total of the rows, use `SUM`.

Both are fields with a formula, so you can also type `FORMAT_DATE(TODAY(), "long")` or
`TERBILANG(invoice.total, "rupiah")` in **Expression**.

#### Charts

Click **Chart** and choose **Bars**, **Lines** or **Pie**. With **Typed values** you fill in the categories
and values yourself. To use your data, choose a list under **Data**, then the columns for **Category** and
**Value**. The lists come from **Sample data**, so load that first.

A chart prints up to 40 rows. A pie names up to eight parts and puts the smallest ones together as
"Other". The values on the axis follow the language of the report.

**Page number** goes to the selected page header or footer. With another band selected it goes to the
page footer, which is added when the report has none, so the number prints on every page. Drag it to
put it somewhere else.

**2, 3 or 4 signatures** adds columns with a role, room to sign, a line, a name and a date in a band of
their own at the end of the report, which stays on one page. Drag the button to put them in another
band. The words follow the language of the report. The block is one group: double-click it, and
then a text, to change the words.

### Data, parameters, repeating rows, and totals

**Sample data** supplies values for testing; it is not an automatic production
connection. Here `invoice` is one object and `lines` is a list of two rows. Replace
the left-hand **Sample data** with:

```json
{
  "invoice": {"number": "INV-001", "customerName": "Example Store", "total": 30000},
  "lines": [
    {"description": "Book", "quantity": 2, "unitPrice": 10000, "amount": 20000},
    {"description": "Pencil", "quantity": 1, "unitPrice": 10000, "amount": 10000}
  ]
}
```

1. In the invoice template select the customer field in Layers or on the canvas and check
   its **Binding path** is `invoice.customerName`. Preview should read `Example Store`.
2. Select the table and ensure **Dataset** is `lines`. Open **Preview** and check
   that both Book and Pencil rows appear under the matching columns. If they do
   not, inspect the dataset, column definitions, and warnings; templates do not
   automatically have identical columns.
3. To try totals, select a field that supports Expression and use an expression
   appropriate to the template's group and columns. For example,
   `SUM(group.principal)` needs a group with a `principal` column; do not assume it
   applies to `amount`. Compare against a manual calculation: this invoice totals 30,000.
4. Alternatively select the target table and choose **Import data (CSV/JSON)**. CSV
   needs column headers; JSON may contain an array of rows or a dataset object. The
   import retains other existing datasets but replaces the dataset with the same
   target name. Imported files are limited to 2 MiB. Fix invalid JSON before Preview/Export.

If by **report parameters** you mean a date, contract number, or customer name,
provide an example value in Sample data and bind the relevant field to its path.
There is currently no separate runtime parameter form, automatic database connection,
or query builder in this screen. Page size, orientation, and margins are in Page.

### Code, Preview, export, and save

- **Design** edits objects visually. **Code** edits a native JSON draft; click
  **Apply JSON**. Invalid JSON cannot replace the last valid design. The draft is
  retained across tabs; apply it before saving. To discard it, return to Home and choose Discard changes; this also discards other unsaved report changes.
- **Preview** renders with sample data and does not automatically save the source.
  Click **Refresh preview** after changing data.
- **Save** writes the native source. In **Save and continue / Discard changes /
  Cancel**, choose to save and continue, discard and continue, or remain in the
  editor. If the file changed outside the application, reopen it before saving.
- Select a format and click **Export**. PDF is useful for page review, HTML for a
  browser, CSV for table data, XLSX for spreadsheets, and DOCX for documents. An
  exported file is output, not the `.report.json` design source.
- Read warnings before downloading. PDF may clip content or replace unsupported
  characters with `?`. CSV drops layout. XLSX writes a worksheet for each table
  and DOCX writes the report title and tables. Check amounts, rows, appearance,
  and printing yourself before business use. See the [compatibility matrix](../COMPATIBILITY_MATRIX.md)
  for capabilities by format.

### Practice opening and changing a `.yrf`

The first editable text object is selected when a file opens. Click another object on
the page or in Layers, change **Caption** on the right, then choose **Save**.
Double-clicking an editable text object focuses that field. For a textbox with an
existing `dataField` property, **Data field** changes that existing binding name.
Lines stored as endpoints can be selected and moved. Textbox and binding edits are
experimental and must be checked in the vendor runtime.

In the left **Add** tab, click **Text**, **Field**, **Box**, or **Line** to add to
the selected object's band, or drag a button onto a band on the page. Select an
object to edit its text, position, size, binding, and existing string/number/boolean properties
on the right. Use **Code** for structured values. Select **Save** when finished;
new objects and their appearance still need verification in WaiReport.
To delete an object, select it and click **Remove object**. The change is written
when you save the report.

1. Click **YRF (.yrf)**, choose a folder, and select a file from the list; or enter
   its path and click **Open .yrf**. **Design (approximate)** shows estimated
   proportions, not a proven vendor print rendering.
2. Select an object in Layers or on the canvas. Supported objects can be dragged
   and resized with eight handles; **Caption** and `left`, `top`, `width`, `height`
   remain available for exact values. Geometry uses unverified raw vendor units, not
   mm. Use **Design page** when the file contains more than one explicit page.
   Known format-specific objects expose their supported fields on the right. Explicit Code 128
   and QR values update their symbols. A subreport pointing to a sibling `.yrf` has an
   **Open linked YRF** button.
3. Click **Save** to write the opened original after a hash check. In **Code**,
   locate the selected object's JSON entry. Choose **Edit source** to stage text edits and **Save** to validate and write
   them. Unsaved drafts trigger Save / Discard / Cancel when leaving or opening
   another file.
4. **+ New .yrf** creates an experimental file from a template after explicit
   acknowledgement. The **Vehicle collateral form** is available as native and experimental
   YRF. Generated YRF stores simple data field names and leaves vendor data sources out.
   The local design uses raw geometry and does not reproduce vendor print pagination.

### When the result is unexpected

| Symptom | Try this |
| --- | --- |
| Folder/file is missing | Select the correct folder or enter its path manually; check the extension and list. |
| Page panel is missing | Click empty paper to deselect the object. |
| Text is clipped | Increase W/H, reduce font size, and check the overflow warning. |
| Empty table / value `—` | Check JSON, dataset name, binding path and column names; refresh Preview. |
| Preview/Export is blocked | Fix sample JSON and read the error message. |
| Saving a Code draft is blocked | Apply valid JSON, or return to Home and choose Discard changes (this also discards other unsaved changes). |
| PDF differs | Read format warnings and manually check characters, table content, totals and pages. |
| `.yrf` looks wrong | The canvas is approximate; check the copy in the vendor runtime and do not assume a verified scale. |

## Report Studio

Open **Report Studio** from Home. Use **Report guide** in either the native or YRF workspace for a short walkthrough. Open or close the bands in **Layers** with their arrows; selecting an object opens its band.

1. Choose **Open existing report** to pick a report folder and scan it locally.
   With **Create new report**, use **Choose report folder** to change the destination
   before picking a template. The active location is shown in the editable **Report folder** field.
2. The sidebar lists native `.report.json` and `.yrf` files with a small type badge and
   relative path. Search and Refresh are local; scanning never writes files.
3. The workspace has **Design**, **Code** and **Preview**. Design supports move, eight
   resize handles, 1 mm snapping (toggle or hold Alt), drag/click from **Add** for text, field,
   table, form, image, box, line, chart, barcode, watermark, print date, amount in words, page number and signatures, plus properties, parameters and repeat bands.
4. Open **Code** with an object selected to jump to its JSON entry. The native
   editor preserves the last valid draft when JSON fails validation.
   Save is explicit and refuses while a Code draft is not applied.
5. The panel on the right always has the same order: **Transform**, **Content and data**,
   **Text**, **Appearance**, **Layout** and **Advanced**. **Text** has the style presets, font,
   size, bold/italic/underline/strikethrough, lists, alignment, line height, letter spacing and
   wrap text. Select several objects with Shift/Ctrl/Cmd-click to align, group, move or delete
   them; a field then changes all of them, and **Mixed** means their values differ. With nothing
   selected, the panel shows the page and the chosen section.
   The left panel has **Layers**, **Add**, **Files** and **Data**. `.yrf` files use the same
   layout without the Data tab. Their style controls edit the vendor `style` string and update
   the approximate canvas; choose **Save** when finished.
   Edits no longer ask for confirmation one by one: change anything, then **Save** to
   finalize (or **Save & Build** to also run the project's `npm run build`). Undo/Redo are
   icon buttons (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z); Preview draft and Discard live under **⋯**.
   Leaving the workspace with a draft opens Save & leave / Discard & leave / Stay.
   Side panels can be resized and folded. New templates **Credit pre-analysis** and **Approval memo** add summary pages,
   two-level table headers, highlighted rows, narrative and signature areas. In Layers
   use ↑/↓ to reorder sections and **Page break before** to start a new page. The report
   header has one **Back to home** button.
6. `.yrf` opens in the same studio. Design is explicitly approximate, Code is editable and
   validated. **Save** replaces the opened file for supported caption, data-field and
   geometry, structural and Code changes with no backup; unsupported vendor edits are refused.
   Creation stays experimental and labelled.
7. Review any export warning before confirming a download. The
   [compatibility matrix](../COMPATIBILITY_MATRIX.md) lists supported actions by format.

In Report Studio,
Align and Group apply to a selection within one band so objects in different page
sections are not aligned using incompatible coordinates.

## Quick map of the React and report workspaces

```mermaid
flowchart LR
  H[Home] --> R[React UI/UX Tool]
  H --> S[Report Studio]
  R --> P[Choose and analyze project]
  P --> C[Select a component]
  C --> I[Edit style, props or events]
  I --> V[Review and test]
  S --> F[Choose report folder]
  F --> L[Choose a report]
  L --> D[Design: select, drag, resize]
  D --> A[Add tab: add objects]
  A --> O[Right panel: change values]
  O --> W[Save in place]
  W --> T[Check output and data]
```

Both workspaces use the same side panels. **Add** on the left has the objects you can place,
and **Layers** has the objects already there. Their groups fold, and the application remembers
which ones you folded. Select an object on the page or in Layers to change it on the right.
**Back to home** asks what to do when changes are unsaved. For `.yrf`, use **Undo** or **Redo** in
Design to reverse draft actions such as a property edit or a drag. **Save** writes
the opened original after a hash check. Verify the output in WaiReport before
business use.

### YRF: view the page and edit several objects

A YRF report opens with the whole page in view. Use **Fit page**, **Fit width** or the
zoom buttons. An orange dashed line marks the end of the paper. **Show hidden** displays
objects and sections that WaiReport does not print; they appear faded.

Shift-click objects or draw a box around them to select several, then drag one of them to move
the group, pull a handle to resize them together, or use the align buttons. Protected objects
stay in place and the status bar counts them. Copy, paste, duplicate and delete work on objects
whose layout is known. Arrow keys move the selection about 1 mm, or 5 mm with Shift. Choose **Save**
to write the changes.

### YRF: image and static layouts

In YRF Design, select a band and choose **Image**. Select the image and use
**Import image** (PNG, JPEG or WebP, up to 2 MiB). Resize on the canvas or in
Geometry, then choose **Save**. **Table layout** and **Form layout** insert
separate editable objects as static starting layouts. Verify the result in WaiReport.

### Review changes and export warnings

In React Studio, choose a change in **Changes** to open its source. For an
ambiguous canvas selection, use **Possible source locations** to see matching
source. When closing a tab, **Save file draft** and **Discard file draft** apply
to the source file shown in the dialog. Tabs backed by that file share its draft.
**Close tab, keep draft** leaves it in **Changes**. The project-wide
**Discard Draft** command also removes the recovery snapshot.
During Save, the tool can rebase a draft over an external edit when the changed spans
are separated by at least one line break. A conflict keeps the draft available.

In Report Studio, choose a format and select **Export**. If the format changes
the output, review its warnings before choosing **Download anyway** or
**Change format**. Exports without warnings download immediately.

In **Sample data**, enable **Review and map CSV or TSV columns** or choose **Import XLSX**.
Choose a worksheet when available, check the preview, and map headers to field names.
Set field types and required values in **Dataset field rules**. Validation errors
preserve the previous sample. In **Insert sections**, import PDF pages as images or
use experimental editable text import for left-to-right text, including rotation. **Linked subreports**
reads the latest saved native report along a relative path in the original report
folder. Use **Linked report parameters** to set literal values for that link.
Choose **Add barcode** for Code 128 or QR Code. Select an object to lock its
contents and style in Design or hide it from Preview and export.

### Native table columns and rows

Select a native table to edit its columns on the right: set field key, heading, relative width, alignment and numeric format. Add or remove static rows when the binding path is empty, or enter a dataset path to use sample data. Change header and border colors, border width and row height. Save, reopen and check Preview and PDF warnings for clipped values. Percent values are entered in percentage points (13.5 displays as 13.50%).


To create a total, select a native Field and enter a dataset and field such as `lines.amount` in **Create a total**. Choose **Use total formula**, then Preview with sample data. For a group footer, `group.amount` uses the current group. Verify the output and rounding against independently calculated values.


New native reports start on A4 (210 × 297 mm); existing reports keep their saved paper size. Use **Zoom in** and **Zoom out** or the slider to change the screen view. Toggle **Grid** and **Ruler** for alignment; these guides do not print. In YRF the ruler shows unverified raw units. Select an object and choose **Background** and **Border color**; changing border color enables a visible border. Check Preview and exported PDF. YRF fill and border previews are approximate and should be checked in WaiReport.


For grouped table headings, give adjacent columns the same **Header group (optional)** value. Use **Repeat table heading on each page** to control continuation pages. Use **Add flowing text section** in Structure for simple narrative that continues across pages; check the result because wrapping uses an approximation. For conditional colors, select text or a field, enter a condition such as `invoice.total > 100` and set the colors in **Conditional style**. Conditions affect Preview/PDF; verify with sample data.


To highlight table rows, select a table and set **Conditional table rows**, for example `row.amount < 0`, plus a text or fill color. Use **Add row rule** for another condition. Preview with matching and non-matching rows; the last matching color wins.

### Multi-level table headings and merged cells

1. Select a native table and configure its columns first. In **Advanced table structure**, choose **Edit header rows**.
2. Change each heading and its column/row spans. Choose **Add header row** for another level. The spans must cover the complete grid; fix any red message before saving. Custom header rows replace the optional column groups.
3. Under **Merged body cells**, choose **Add merge**. Set the starting row and column (both start at 1) and the number of rows and columns to join. The first cell supplies the displayed value; avoid overlapping ranges.
4. Enter representative **Sample data**, select **Preview**, and check every page before saving or exporting. HTML keeps a multi-row merge together when it fits on a page. If it cannot fit, cells remain separate. PDF and other exports can simplify these features and show a warning.

In **Layers**, expand a section to rename it and use its layer controls to change the order of elements within that section. Select a data field to choose a field from the available sample data, or enter its binding path manually.

The native **Layers** list shows the selected section with frontmost objects first.
Select a row to select the object, search by type or ID, or use the arrows to move it
forward/backward or to the front/back. These changes remain a draft until **Save**;
Undo/Redo also work. Ordering across different sections is not supported here.

For a native image, choose **Image fit → cover** to fill its frame. Adjust **Image position horizontal (%)** and **Image position vertical (%)** from 0 to 100 to choose which part remains visible; 50 centers the image. The same position is used in Design, Preview and PDF. For an embedded asset, use **Crop image** to choose the rectangle to keep.
**Apply crop** changes the draft asset and preserves the frame. Use **Undo** to restore it.

### Report parameters

In the native report sidebar, choose **Add parameter**, enter a name such as `customer`, select its type, and optionally set a default. Select a field and use `parameters.customer` as its binding path or expression. For expressions, use names made of letters, digits and underscores, starting with a letter or underscore. In **Sample data**, override the default with `{"parameters":{"customer":"Example customer"}}`; Preview and PDF use the override. Preview and export warn when a required value is missing or its type is incorrect; they do not block output. Check the warnings and values before exporting.
