# Changelog

All notable changes to this local-first project are recorded here. Git remains the
authoritative history; entries describe user-visible behavior.

## Unreleased

- Print a picture from the data, such as the signature or logo of a branch. **Picture from data** names
  the field, and a sample picture stays in the sample data, outside the report file. An export says
  how many places stay empty.
- Put a watermark such as DRAFT or COPY on every page of a native report, slanted or horizontal.
  Text under it stays readable in Preview and PDF.
- Add a print date and an amount in Indonesian words (terbilang) with a button. Design shows the
  result, and formulas can use `TODAY()` and `TERBILANG(value, "rupiah")`.
- Add a chart with a button: bars, lines or a pie, from typed values or from rows of the data. Design
  shows the chart itself instead of a frame with its title.
- Draw charts the same way in Design, HTML and PDF: round axis steps in the report language, a legend
  for several series, and names with percentages beside a pie. The colors of pies and of several
  series changed so that they stay apart for color-blind readers. A chart with a data field no longer
  prints its typed values when that data is missing.
- Use the rows of the group for charts, crosstabs and barcodes in a PDF group section, as HTML does.
- Print a date without a time on that day in every time zone. It could move by one day.
- Let text go around images, boxes, charts and barcodes in native reports: square, top and bottom,
  tight, through, in front or behind, with a side and distances. The outline has points to drag and
  can follow the visible part of an image. Design, HTML and PDF use the same lines.
- Tie an object to a text so that both move together, and use one wrapping for new objects.
- Set text wrapping of React elements with one choice that writes the CSS as one change. `.yrf` objects
  can go in front of or behind the others; the choices that do not apply give a reason.
- Continue long text and field values on the next line in PDF. They used to run off the page. An
  export says which text does not fit in its box.
- Add tools beside the canvas in React, native reports and `.yrf`: select, text, move the canvas and
  a color picker for the screen. Reports can also draw a box, line or image at the size you drag.
- Add palettes under the right panel for color and swatches. A React swatch writes the CSS variable
  itself, such as `var(--brand)`, so the object follows a later change of the variable.
- Save the look of a report object as a named style in the report, and keep objects in the browser as
  pieces for other reports.
- Make one step to undo of a color choice and of a font name in native reports. Every movement in the
  color picker and every letter used to be a step.
- Save with Ctrl+S while the cursor is in a field of the React editor. The browser's own save dialog
  opened instead.
- Work on the canvas in the same way in React, native reports and `.yrf`. Resize one or several
  objects with one frame, draw a selection box, copy, paste and duplicate, select all, spread
  objects evenly, right-click for the actions that apply, and use one table of shortcuts.
- Show pink lines and distances while an object lines up with another one. Alt switches them off
  and Shift keeps the drag on one axis. Hold Space to move the canvas, and use Ctrl+scroll or a
  pinch to zoom.
- Show where a new React element will go before it is dropped: before, after or inside. Areas that
  code controls say so at the pointer. **Element with settings** offers the same places.
- Double-click plain text on the React canvas or a `.yrf` caption to edit it in place.
- Line up React objects with their container or the page as well as with each other.
- Apply a key that follows a click at once to the object that was clicked. Delete or Ctrl+D could still
  act on the object selected before it.
- Save text that is being typed on the React canvas with Ctrl+S.
- Keep the tab or dialog that is open on the React canvas after two quick edits. The page could reload
  and close it.
- Print lines of native reports in their own color, thickness and direction in PDF. Every line was thin
  and black, and a vertical one was almost invisible. Design shows the color too, which was always grey.
- Draw vertical lines, and set the direction, thickness and a dashed or dotted style. A new `.yrf` made
  from a native report keeps vertical lines vertical.
- Print the lines, box fills and table header colors of an exported HTML report. Browsers left them out.
- Put pictures straight on a native report: choose a file with **Add image**, drop files on the page or
  paste. The picture keeps its proportions. One that is too heavy, or that a PDF cannot print, is
  converted, and a photo that a phone stored sideways is turned upright.
- Add a page number with one click. It goes to the footer that prints on every page, and its text can be
  changed. PDF uses its color and weight.
- Add a signature block with two, three or four columns, in the language of the report.
- Keep finding the right React object after many moves in a row.
- Refuse a second table in one report section when copying, since it showed the rows of the first, and
  refuse a section that is too low for an object that moves with its text.
- Keep the keys of the React editor to that editor. Delete and Ctrl+Z in Report Studio could also
  change the React project that was open behind it.
- Write new inline style properties without a stray space before the comma.
- Use the same side panels for React, native reports and `.yrf`. The left one has Layers, Add and
  Files, plus Data for native reports. The right one keeps its sections in one order, and each
  section folds and stays folded. Press Tab on the canvas to hide or show both panels.
- Show the current position, size, font, colours and spacing of a React object in fields that
  can be edited. Enter or leaving a field applies it, Escape restores it, and the arrow keys step
  a number by 1, or by 10 with Shift. One field changes every selected object; **Mixed** marks
  values that differ.
- Keep every edit made quickly after another, and the object selected meanwhile. Save includes a
  value that is still being typed.
- Mark the selection with a thin blue outline and the object's name instead of a coloured fill,
  so the object's own colours stay visible.
- Replace the separate Pages and Components views, the icon rail, the Formatting palette and the
  Style, Layout, Events, Data and A11y tabs with these panels. The Advanced section lists the CSS
  properties it can write.
- Use larger text and click targets, neutral colours and one accent colour in both editors.
- Create a native report from the New report dialog, also while another report is open. The zoom
  of each report file is remembered.
- Use the arrow and Tab keys right after pressing a `.yrf` object. A property that is still being
  typed is applied to its own object before another one is selected.
- Return to the top of the canvas in Design after scrolling in Code.
- Draw an edit that is made while the canvas is still loading, and keep an object selected when it
  is clicked just as the previous edit finishes. Interact takes clicks right after an edit.
- Keep error messages in the Console instead of dropping them a few seconds later.

- Keep several selected report objects together. Dragging no longer stops halfway, spacing
  stays the same at the page edge, and objects stay inside the printable width. Dropping on
  another section moves them there, or returns them with a reason when they do not fit.
- Duplicate every selected report object. Copies of grouped objects form their own group.
  Undo inside a text field no longer changes the canvas.
- Add a React palette item to the container under the pointer instead of the selected one.
  A selection box starts on empty page areas and picks only the objects it encloses.
- Delete several React objects in one step. Objects controlled by code refuse a drag at once
  and no longer hold back the rest of the selection.
- Move `.yrf` objects with the arrow keys. Open native reports at the zoom that fits their
  width, and leave them with one **Back** button.
- List the keyboard shortcuts for React, native reports and `.yrf` in both user guides and
  in the application's guides.
- Open screens in Design with the context providers that they and their components need, also
  when the context and its provider are in different files. These screens stopped with an error.
- Show a popup that opens through a property such as `open` or `isOpen`. A component that shows
  nothing with its current props says so instead of stopping with an error.
- Edit text and simple literal properties of content that appears under a condition in code, such as
  `open && …` or a tab panel. The condition, position and structure stay in code.
- Switch tabs and open menus in Design with **Interact** above the canvas, then edit what is shown.
  The open tab stays open after an edit.
- Select a component from its disabled button when its text is unique on the screen.
- Preview a new Tailwind project before its dependencies are installed.
- Select the object that was clicked while an edit is still being applied; that click was lost.
  Redo also works while the canvas has the focus.
- Analyze large projects about twice as fast, and apply edits to them about three times as fast.

- Show on the React canvas what Save writes. Drag, arrow keys and alignment measure the
  real result in the page and save those margins. Up to 100 objects move together, a
  nested child moves once, and a component that ignores its position returns with a warning.
- Keep edits on the object that was clicked after a drag. Page tabs keep drafts, selection
  and scroll position, arrow keys stay with the selected object, and messages name the
  file changed by Undo and the tab closed to make room.
- Render Desktop at 1280 px and scale it to fit, with a notice when Tailwind or PostCSS
  styles are missing. Shift+click also adds objects to the selection.
- Open each canvas screen at its own scroll position. A screen could open part-way down
  after the previous one was scrolled.
- Say that style presets go to the draft, and describe the Next.js runtime in the in-app guide.

- Open YRF reports with the whole page in view, with **Fit page** and **Fit width**. Sections
  that can grow now push the next section down, so their contents no longer overlap.
  Landscape reports use a landscape page, and text scales with the page.
- Leave out YRF objects marked as not visible and sections without height, as WaiReport
  does. **Show hidden** brings them back for editing.
- Select, drag, align and save any number of YRF objects together. Shift-click no longer
  moves the page, and negative positions stay unchanged unless you move them.
- Turn on the vendor background setting when a fill is applied to YRF text. Say when a
  YRF file is empty.

- Print report field labels above their values in Preview and PDF. PDF text no longer
  overlaps its label, and text, fields and page numbers follow their alignment.
  Right-aligned table headers line up with their values.
- Show sections in print order in Design. Saved report files keep their stored order.
- Follow the report language for page numbers without an explicit format, and format
  date fields in PDF as in Preview. Dates without a time no longer depend on the time zone.
- Describe edits as a draft that is written on Save. Leaving a project without a draft
  no longer asks for confirmation. The selection label and preview button hints follow
  the interface language.

- Preserve mounted React state during draft edits and Undo in supported isolated
  component modules. Show a detected Next.js route's source alongside the running preview.
- Set literal parameters for individual linked reports. Preview and PDF read those
  values independently of the parent and leave the linked files intact.
- Crop an embedded native report image with a visual preview and Undo/Redo. The
  cropped asset uses the same frame in Design, Preview and PDF.
- Preserve Euro and typographic punctuation supported by WinAnsi in PDF export.

- Restore the React Design canvas when a touch drag is canceled or loses capture.
  Only the active pointer can finish a drag and stage a source edit.

- Preview and edit explicit Code 128 and QR values in YRF, while preserving legacy
  barcode payloads. Preview basic RTF text styles and open same-folder linked YRF files
  through the normal unsaved-draft prompt.
- Preserve object rotation in native PDF export. Editable PDF text import now keeps
  the angle of left-to-right text and still offers image import for scans and graphics.

- Fill declared component Board props through controls for strings, numbers, booleans
  and literal choices. Apply preserves the live isolated preview.
- Inspect explicit YRF pages and flag bands that exceed the raw paper height.
  Edit selected local fields for AR.DataControl, AR.XML, AR.Barcode, rtf and subReport.
  Save and Save copy protect scripts and format payloads outside those fields.
- Create a generic A4 vehicle collateral form from Report Studio. Experimental YRF
  creation preserves simple field binding names in its generated textboxes.

- Load only the Code 128 and QR encoders in Report Studio. Tests compare the
  output geometry with the previous encoder.
- Stack up to four eligible local providers in isolated Design. Keep Board props
  when changing providers and resume a tab switch requested during preview setup.
- Roll back files already written when a later file changes during draft Save.
  Preserve the external edit and the pending draft for retry.
- Keep native report moves and resizes attached to their active pointer. Escape
  cancels the gesture and completed gestures can be undone in one step.

- Jump from a selected object to its source line in React, native Report, and YRF
  Code views. React highlights the line and report editors place the caret at the object.
- Review a unique top-level CSS token before applying it. Plain stylesheets can
  update through Vite HMR during Apply and Undo, preserving live input.
- Run Save & Build as one project operation. A failed draft save preserves the
  draft and skips the build.
- Coordinate YRF Save and Save copy between Studio processes. Allow Unicode
  filenames for native reports and linked subreports.
- Preserve newer manual sample data when an import finishes late. Paste an image
  onto a selected report image and undo the replacement independently.

- Share `.yrf` validation across Save and Save copy. Preserve scripts and opaque vendor
  objects. Newly created reports can be saved immediately, and template conversion lists
  omitted features and approximations.
- Edit required and typed dataset fields. Mapping, quick import and sample validation
  keep the previous sample when an import fails.
- Link compatible native reports within the current folder. Preview and export resolve
  the latest saved child sections with bounded traversal and cycle detection. An
  experimental PDF import mode extracts simple horizontal text as editable objects.
- Lock native report content or hide objects from output. Keep the first merged row group
  with its preceding section when the group fits on a new page.
- Read literal Next.js base paths. Transfer Component Boards as validated JSON and choose
  a local Provider for isolated Design. Identical external draft changes retain disk bytes
  and modification time during Save.
- Preserve Playwright JSON reports and first-attempt failure traces on each CI OS.

- Fill named Next.js route parameters in the runtime preview.
- Apply local component boards and literal Storybook args without reloading the isolated preview.
- Open saved source in VS Code, recognize direct local React context providers, and rebase separated draft line hunks.
- Check report data types by record, group objects across sections, protect objects from Design deletion, and keep a fixed section with the next section.
- Draft Save rebases external edits separated by a line break. Overlapping and same-line edits preserve the draft and show a conflict.
- Generate a Next.js App Router starter or start the installed project's loopback runtime. Use concrete paths for dynamic routes.
- Map CSV, TSV and XLSX columns. Insert PDF pages as images and copy editable subreport sections.
- Add Code 128 and QR Code to native reports, with shared geometry in Design, HTML and PDF.
- Closing a React Studio tab can save, discard or retain its source-file draft.
  Project-wide Discard clears the recovery snapshot. Switching tabs synchronizes the preview.
- Changes links to source and restores action and object entries after a reload.
  Build and Save & Build run the approved npm build script for the active project.
- The Report Studio launcher supports keyboard focus trapping and Escape. Preview,
  Export and Save wrap on narrow viewports. Export warnings appear before download.
- YRF Design supports Undo and Redo for draft edits.
- Native report saves check the original folder. JSON and CSV imports report
  duplicate keys, duplicate headers and malformed rows. Report sample data is
  cached per file in the browser tab.
- Native and YRF panel controls fit narrow screens. Native objects can lock
  their position and size or move with their group to another report section.
- PDF exports bar, line and pie charts and crosstabs, with warnings for
  oversized content. XLSX exports every table in its own sheet. DOCX exports
  the report title and tables.
- CI runs the full browser suite and verifies documentation links and third-party notices.

## 0.1.0 — 2026-11-13 (unreleased local build)

### React Studio
- Single-click **Start local preview** consent; removed the second approval modal.
- Only Pages/Components navigation and Design/Code modes; one Help control.
- Draft-first editing with non-blocking edits, `Changes` object list, and Save/Save & Build.
- Up to three route or component/page tabs with per-tab selection, inspector and zoom.
- Logical selection for compound controls (`Form.Field`, date/range), Cmd/Ctrl+click
  multi-selection, one-step group movement.
- Code view reveals the selected object's file and line.
- Console persists warnings/errors per project.
- Removed header draft badges; footer `Changes` is authoritative.

### Report Studio
- Icon-based start launcher (Open existing / Create new) that carries into the folder,
  report list and template flows.
- Single folder entry in the left sidebar; removed footer folder input, Formats and YRF
  header buttons, and duplicate YRF entry points.
- Panel-edge chevrons plus resizable persisted panels.
- Native and YRF inspector: Alignment and Layers above Object Properties; layer list is
  grouped by band, topmost first, with icons and selection.
- **One Save** for YRF writes the opened original in place with a content-hash conflict
  check, no backup and no `.edited` copy; Save copy/Preview change removed.
- YRF layer reorder accepts non-scripted vendor objects (including `rtf`); scripted objects
  stay protected.
- Start dialog removed the verbose intro and now uses professional icon tiles.

### Documentation
- Regenerated Home, guide, analysis, React canvas, report launcher and report editor
  screenshots.
- Updated EN/ID guides and README flow, capabilities, and safety text.
- Added release-readiness and testing notes. No test output, logs, or temporary files are
  committed.

### CI
- Windows build runner now invokes `npm run build` through `ComSpec` so spawn no longer
  fails with `EINVAL`.
- Browser CI runs the stable React Studio suite and focused Report smoke journeys while
  the full historical Report suite is migrated.

### Known limitations
- YRF vendor rendering/z-order is not verified against WaiReport; canvas is approximate.
- YRF Undo/Redo history is not implemented.
- Drag/resize preview sync still refreshes the iframe for structural edits.
- Windows/Linux and large-project performance are not verified.
