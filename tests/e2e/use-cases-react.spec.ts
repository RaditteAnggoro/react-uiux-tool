import { test, expect } from "./studio-fixture";
import { openSection, openTab } from "./panels";
import type { Page } from "@playwright/test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const roots = new Set<string>();
test.beforeEach(async ({ page }) => {
  await page.route("**/api/pick-directory", (route) => route.fulfill({ json: { path: "", unavailable: false } }));
  await page.addInitScript(() => localStorage.setItem("uiux-language", "en"));
});
test.afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  roots.clear();
});
async function folder(prefix: string) {
  const root = await mkdtemp(path.join(os.tmpdir(), prefix));
  roots.add(root);
  return root;
}

const canvas = (page: Page) => page.frameLocator('iframe[title="Live preview"]');
const ready = (page: Page) => expect(page.locator('.frame-shell[aria-busy="false"]')).toBeVisible({ timeout: 30_000 });
const drafts = (page: Page) => page.locator(".studio-header");
async function changeText(page: Page, text: string, count: number) {
  await openTab(page, "right", "Style");
  await page.getByLabel("Text content").fill(text);
  await page.getByLabel("Text content").press("Control+Enter");
  await expect(drafts(page)).toHaveAttribute("data-draft-count", String(count));
}
async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(drafts(page)).toHaveAttribute("data-draft-count", "0");
}

const HEADINGS = {
  blank: "Your next idea starts here.",
  dashboard: "A clearer view of your work.",
  form: "Make room for your next idea.",
  operations: "One place to stay in sync.",
} as const;
async function create(page: Page, options: { parent: string; name: string; framework: "Vite + React" | "Next.js"; template: string; styling: string }) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /New Project/ }).first().click();
  await page.getByLabel("Parent directory").fill(options.parent);
  await page.getByLabel("Project name").fill(options.name);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: options.framework }).click();
  await page.getByLabel("Template").selectOption(options.template);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Components & styling").selectOption(options.styling);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".detail-list")).toContainText(options.template);
  expect(await readdir(options.parent), "the plan writes nothing").toEqual([]);
  await page.getByRole("button", { name: "Create files" }).click();
  await expect(page.locator(".analysis-page")).toBeVisible();
}

for (const template of Object.keys(HEADINGS) as (keyof typeof HEADINGS)[]) {
  for (const styling of ["css", "css-modules", "tailwind"]) {
    test(`a new Vite project (${template}, ${styling}) can be created, edited and saved`, async ({ page }) => {
      const parent = await folder("uiux-new-");
      await create(page, { parent, name: "My app", framework: "Vite + React", template, styling });
      const root = path.join(parent, "My app");
      expect((await readdir(root)).includes("node_modules"), "nothing is installed").toBe(false);
      const file = path.join(root, "src/App.tsx");
      const before = await readFile(file, "utf8");
      await page.getByRole("button", { name: "Start local preview" }).click();
      await ready(page);
      const heading = canvas(page).getByRole("heading", { name: HEADINGS[template] });
      await heading.click();
      await changeText(page, "Edited in the canvas", 1);
      await expect(canvas(page).getByRole("heading", { name: "Edited in the canvas" })).toBeVisible();
      expect(await readFile(file, "utf8"), "a draft does not touch the file").toBe(before);
      await save(page);
      expect(await readFile(file, "utf8")).toBe(before.replace(HEADINGS[template], "Edited in the canvas"));
    });
  }
}

for (const styling of ["css", "tailwind"]) {
  test(`a new Next.js project (${styling}) is created and inspected without a live preview`, async ({ page }) => {
    const parent = await folder("uiux-new-next-");
    await create(page, { parent, name: "next-app", framework: "Next.js", template: "dashboard", styling });
    const root = path.join(parent, "next-app");
    expect(JSON.parse(await readFile(path.join(root, "package.json"), "utf8")).dependencies.next).toBeTruthy();
    expect(await readFile(path.join(root, "src/app/page.tsx"), "utf8")).toContain("App");
    await expect(page.locator(".analysis-page")).toContainText(/next/i);
  });
}

const APP: Record<string, string> = {
  "package.json": JSON.stringify({ name: "order-desk", scripts: { dev: "vite" }, dependencies: { react: "19", "react-dom": "19" }, devDependencies: { vite: "8", typescript: "5" } }),
  "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "react-jsx", strict: true, moduleResolution: "Bundler", module: "ESNext" }, include: ["src"] }),
  "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
  "src/main.tsx": 'import { createRoot } from "react-dom/client";\nimport App from "./App";\nimport "./styles.css";\ncreateRoot(document.getElementById("root")!).render(<App />);\n',
  "src/styles.css": "body{margin:0;font:14px/1.5 sans-serif}.menu ul{margin:0;padding:4px}.overlay{position:fixed;inset:0;background:#0006;display:grid;place-items:center}.dialog{background:#fff;padding:20px;width:340px}",
  "src/App.tsx": `import { useState } from "react";
import MenuBar from "./components/MenuBar";
import Orders from "./screens/Orders";
import Customers from "./screens/Customers";

export default function App() {
  const [screen, setScreen] = useState<"orders" | "customers">("orders");
  return (
    <div className="app">
      <MenuBar onOpen={setScreen} />
      {screen === "orders" ? <Orders /> : <Customers />}
    </div>
  );
}
`,
  "src/components/MenuBar.tsx": `import { useState } from "react";

export default function MenuBar({ onOpen }: { onOpen?: (screen: "orders" | "customers") => void }) {
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label="Main menu">
      <strong>Order desk</strong>
      <div className="menu">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>File</button>
        {open && <ul role="menu"><li role="menuitem">New order</li></ul>}
      </div>
      <button type="button" onClick={() => onOpen?.("customers")}>Customers</button>
    </nav>
  );
}
`,
  "src/components/ConfirmDialog.tsx": `export interface ConfirmDialogProps {
  open: boolean;
  onClose?: () => void;
}

export default function ConfirmDialog({ open, onClose }: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <div className="overlay">
      <div role="dialog" aria-label="Confirm" className="dialog">
        <h2>Delete this order?</h2>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
`,
  "src/components/Toast.tsx": `export default function Toast({ message }: { message?: string }) {
  if (!message) return null;
  return <div role="status"><strong>Notice</strong><p>{message}</p></div>;
}
`,
  "src/screens/Orders.tsx": `import { useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog";

export default function Orders() {
  const [tab, setTab] = useState<"summary" | "items">("summary");
  const [confirm, setConfirm] = useState(false);
  return (
    <main>
      <h1>Orders</h1>
      <div role="tablist">
        <button type="button" role="tab" aria-selected={tab === "summary"} onClick={() => setTab("summary")}>Summary</button>
        <button type="button" role="tab" aria-selected={tab === "items"} onClick={() => setTab("items")}>Items</button>
      </div>
      <section hidden={tab !== "summary"}><h2>Open orders</h2><button type="button" onClick={() => setConfirm(true)}>Delete order</button></section>
      <section hidden={tab !== "items"}><h2>Order items</h2></section>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} />
    </main>
  );
}
`,
  "src/screens/Customers.tsx": `export default function Customers() {
  return (
    <main>
      <h1>Customers</h1>
      <form><label>Name<input name="name" /></label><button type="button">Search</button></form>
    </main>
  );
}
`,
};

async function openDesk(page: Page) {
  const root = await folder("uiux-desk-");
  for (const [file, content] of Object.entries(APP)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(root);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.getByRole("button", { name: "Start local preview" }).click();
  await ready(page);
  return { root, read: (file: string) => readFile(path.join(root, file), "utf8") };
}
const row = (page: Page, key: string) => page.locator(`.source-explorer [data-tree-key="${key}"], .layer-tree [data-tree-key="${key}"]`);
async function expand(page: Page, ...keys: string[]) {
  for (const key of keys) if ((await row(page, key).getAttribute("aria-expanded")) !== "true") await row(page, key).click();
}
async function openComponent(page: Page, dir: string, name: string) {
  await openTab(page, "left", "Files");
  await expand(page, "dir:src", `dir:src/${dir}`, `file:src/${dir}/${name}.tsx`);
  await row(page, `component:src/${dir}/${name}.tsx#${name}`).click();
  await expect(page.locator(".page-tabs [role=tab][aria-selected=true]")).toContainText(name);
  await ready(page);
}
/** Opens every branch below a component and selects the element whose row shows the text. */
async function selectInTree(page: Page, file: string, text: string) {
  const closed = page.locator(`.layer-tree [data-tree-key^="element:${file}:"][aria-expanded="false"]`);
  while (await closed.count()) await closed.first().locator(".explorer-chevron").click();
  await page.locator(`.layer-tree [data-tree-key^="element:${file}:"]`).filter({ hasText: text }).last().click();
}

test("a popup that needs an open prop is shown, edited and saved without changing how it opens", async ({ page }) => {
  const { read } = await openDesk(page);
  await openComponent(page, "components", "ConfirmDialog");
  const title = canvas(page).getByRole("heading", { name: "Delete this order?" });
  await expect(title).toBeVisible();
  await title.click();
  await changeText(page, "Remove this order?", 1);
  await canvas(page).getByRole("button", { name: "Cancel" }).click();
  await changeText(page, "Keep it", 2);
  await save(page);
  const file = "src/components/ConfirmDialog.tsx";
  expect(await read(file)).toBe(APP[file]!.replace("Delete this order?", "Remove this order?").replace(">Cancel<", ">Keep it<"));
  expect(await read("src/screens/Orders.tsx")).toBe(APP["src/screens/Orders.tsx"]);
});

test("a component that shows nothing explains why, and appears once its props are set", async ({ page }) => {
  await openDesk(page);
  await openComponent(page, "components", "Toast");
  await expect(page.getByText(/shows nothing with its current props/)).toBeVisible();
  await page.getByText("Component boards", { exact: true }).click();
  await page.getByRole("textbox", { name: "Props JSON" }).fill('{"message":"Saved to the list"}');
  await page.getByRole("button", { name: "Apply props" }).click();
  await expect(canvas(page).getByText("Saved to the list")).toBeVisible();
  await expect(page.getByText(/shows nothing with its current props/)).toHaveCount(0);
});

const interact = (page: Page) => page.getByRole("button", { name: "Interact", exact: true });
/** The canvas takes clicks for the screen itself while Interact is on. */
async function operate(page: Page, action: () => Promise<void>) {
  await interact(page).click();
  await expect(interact(page)).toHaveAttribute("aria-pressed", "true");
  await action();
  await interact(page).click();
  await expect(interact(page)).toHaveAttribute("aria-pressed", "false");
}

test("a menu entry shown under a condition can be opened, reworded and saved, but not restructured", async ({ page }) => {
  const { read } = await openDesk(page);
  const file = "src/components/MenuBar.tsx";
  await openComponent(page, "components", "MenuBar");
  await canvas(page).getByRole("button", { name: "File" }).click();
  await changeText(page, "Document", 1);
  await expect(canvas(page).getByRole("menuitem")).toHaveCount(0);
  await operate(page, async () => {
    await canvas(page).getByRole("button", { name: "Document" }).click();
    await expect(canvas(page).getByRole("menuitem", { name: "New order" })).toBeVisible();
  });
  await canvas(page).getByRole("menuitem", { name: "New order" }).click();
  await expect(page.locator(".edit-status")).toContainText("only under a condition in code");
  await page.keyboard.press("Delete");
  await expect(drafts(page)).toHaveAttribute("data-draft-count", "1");
  await changeText(page, "Create order", 2);
  await expect(canvas(page).getByRole("menuitem", { name: "Create order" }), "the menu stays open after an edit").toBeVisible();
  await save(page);
  expect(await read(file)).toBe(APP[file]!.replace(">File<", ">Document<").replace(">New order<", ">Create order<"));
});

test("tabs whose content depends on a condition can be switched and edited one after another", async ({ page }) => {
  const file = "src/screens/Loan.tsx";
  const extra: Record<string, string> = {
    // Labels come from data, a tab shows its panel only while active, and Export waits for data.
    "src/components/Tabs.tsx": 'import type { ReactNode } from "react";\nexport default function Tabs({ tabs, active, onChange, children }: { tabs: { id: number; label: string }[]; active: number; onChange: (id: number) => void; children?: ReactNode }) { return <div>{tabs.map((tab) => <button type="button" role="tab" key={tab.id} aria-selected={tab.id === active} onClick={() => onChange(tab.id)}>{tab.label}</button>)}<div>{children}</div></div>; }\n',
    "src/components/Action.tsx": 'export default function Action({ label, disabled }: { label: string; disabled?: boolean }) { return <div><button type="button" disabled={disabled} style={disabled ? { pointerEvents: "none" } : undefined}>{label}</button></div>; }\n',
    [file]: `import { useState } from "react";
import Tabs from "../components/Tabs";
import Action from "../components/Action";

const TABS = [{ id: 1, label: "Detail" }, { id: 2, label: "History" }, { id: 3, label: "Fees" }];

export default function Loan() {
  const [tab, setTab] = useState(1);
  return (
    <main>
      <Action label="Search" />
      <Tabs tabs={TABS} active={tab} onChange={setTab}>
        {tab === 1 ? <h2 title="Main data">Loan detail</h2> : <Action label="Export" disabled />}
        {tab === 3 && (
          <section><h3>Fee list</h3><p>No fees yet</p><a href="/elsewhere">All fees</a></section>
        )}
      </Tabs>
    </main>
  );
}
`,
  };
  Object.assign(APP, extra);
  let desk;
  try { desk = await openDesk(page); } finally { for (const name of Object.keys(extra)) delete APP[name]; }
  await openComponent(page, "screens", "Loan");
  await canvas(page).getByRole("heading", { name: "Loan detail" }).click();
  // Switching works at once, also before the canvas has drawn the edit.
  await page.route("**/api/draft/preview", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  }, { times: 1 });
  await changeText(page, "Loan summary", 1);
  await operate(page, async () => {
    await canvas(page).getByRole("tab", { name: "Fees" }).click();
    await expect(canvas(page).getByRole("heading", { name: "Fee list" })).toBeVisible();
    await canvas(page).getByRole("link", { name: "All fees" }).click();
  });
  await expect(canvas(page).getByRole("heading", { name: "Fee list" }), "a link does not leave the screen").toBeVisible();
  await canvas(page).getByText("No fees yet").click();
  await changeText(page, "Nothing to pay", 2);
  await expect(canvas(page).getByText("Nothing to pay"), "the tab stays open after an edit").toBeVisible();
  const box = (await canvas(page).getByRole("button", { name: "Export" }).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".ui-object-name")).toContainText("Action");
  await openTab(page, "right", "Props & events");
  await page.getByLabel("Property name", { exact: true }).fill("label");
  await page.getByLabel("Literal value").fill("Download");
  await (await openSection(page, "Props")).getByRole("button", { name: "Apply to draft" }).click();
  await expect(drafts(page)).toHaveAttribute("data-draft-count", "3");
  await save(page);
  expect(await desk.read(file)).toBe(extra[file]!.replace("Loan detail", "Loan summary").replace("No fees yet", "Nothing to pay").replace('"Export"', '"Download"'));
});

test("two quick edits do not close the tab that is open on the canvas", async ({ page }) => {
  const file = "src/screens/Fees.tsx";
  APP[file] = `import { useState } from "react";

export default function Fees() {
  const [open, setOpen] = useState(false);
  return (
    <main>
      <button type="button" onClick={() => setOpen(true)}>Show fees</button>
      {open && <p>No fees yet</p>}
    </main>
  );
}
`;
  const original = APP[file]!;
  let desk;
  try { desk = await openDesk(page); } finally { delete APP[file]; }
  await openComponent(page, "screens", "Fees");
  await operate(page, async () => { await canvas(page).getByRole("button", { name: "Show fees" }).click(); });
  await canvas(page).getByText("No fees yet").click();

  // The second edit is still on its way when the first one is drawn, so that drawing contains both.
  let edits = 0, drawings = 0;
  await page.route("**/api/draft/edit", async (route) => {
    edits += 1;
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  page.on("response", (response) => { if (response.url().endsWith("/api/draft/preview")) drawings += 1; });
  await openTab(page, "right", "Style");
  const text = page.getByLabel("Text content");
  await text.fill("One fee");
  await text.press("Control+Enter");
  await expect.poll(() => edits).toBe(1);
  await text.fill("Nothing to pay");
  await text.press("Control+Enter");
  await expect(drafts(page)).toHaveAttribute("data-draft-count", "2");
  await expect.poll(() => drawings).toBe(2);
  await page.waitForTimeout(500);
  await expect(canvas(page).getByText("Nothing to pay")).toBeVisible();
  await save(page);
  expect(await desk.read(file)).toBe(original.replace("No fees yet", "Nothing to pay"));
});

test("the whole-app preview does not offer Interact, because it can reach real services", async ({ page }) => {
  await openDesk(page);
  await expect(interact(page)).toHaveCount(0);
  await openComponent(page, "screens", "Orders");
  await expect(interact(page)).toBeVisible();
});

test("both panels of an in-page tab can be edited, also the one that is hidden", async ({ page }) => {
  const { read } = await openDesk(page);
  const file = "src/screens/Orders.tsx";
  await openComponent(page, "screens", "Orders");
  await canvas(page).getByRole("tab", { name: "Items" }).click();
  await changeText(page, "Lines", 1);
  await canvas(page).getByRole("heading", { name: "Open orders" }).click();
  await changeText(page, "Waiting orders", 2);
  await selectInTree(page, file, "Order items");
  await changeText(page, "Order lines", 3);
  await save(page);
  expect(await read(file)).toBe(APP[file]!.replace(">Items<", ">Lines<").replace(">Open orders<", ">Waiting orders<").replace(">Order items<", ">Order lines<"));
});

test("three open tabs keep their own drafts and one Save writes all of them", async ({ page }) => {
  const { read } = await openDesk(page);
  const edits = [["screens", "Orders", "heading", "Orders", "Sales orders"], ["screens", "Customers", "button", "Search", "Find"], ["components", "ConfirmDialog", "heading", "Delete this order?", "Remove it?"]] as const;
  for (const [index, [dir, name, role, from, to]] of edits.entries()) {
    await openComponent(page, dir, name);
    await canvas(page).getByRole(role, { name: from, exact: true }).click();
    await changeText(page, to, index + 1);
  }
  await page.locator(".page-tabs [role=tab]").filter({ hasText: "Orders" }).click();
  await ready(page);
  await expect(canvas(page).getByRole("heading", { name: "Sales orders" })).toBeVisible();
  await save(page);
  for (const [dir, name, , from, to] of edits) {
    const file = `src/${dir}/${name}.tsx`;
    expect(await read(file), file).toBe(APP[file]!.replace(`>${from}<`, `>${to}<`));
  }
});

test("Undo and Redo work with the keyboard while the canvas has the focus", async ({ page }) => {
  await openDesk(page);
  await openComponent(page, "screens", "Customers");
  const heading = canvas(page).getByRole("heading");
  await heading.click();
  await changeText(page, "Clients", 1);
  await expect(heading).toHaveText("Clients");
  await ready(page);
  await heading.evaluate(() => window.focus());
  for (const redo of ["Control+y", "Control+Shift+z"]) {
    await page.keyboard.press("Control+z");
    await expect(heading).toHaveText("Customers");
    await ready(page);
    await heading.evaluate(() => window.focus());
    await page.keyboard.press(redo);
    await expect(heading).toHaveText("Clients");
    await ready(page);
    await heading.evaluate(() => window.focus());
  }
});

test("a screen gets the providers its own components need, wherever their context is declared", async ({ page }) => {
  const extra: Record<string, string> = {
    // The context value and its provider live in different files, and one provider needs the other.
    "src/context/sessionValue.ts": 'import { createContext } from "react";\nexport const SessionContext = createContext<{ user: string } | undefined>(undefined);\n',
    "src/context/SessionProvider.tsx": 'import type { ReactNode } from "react";\nimport { SessionContext } from "./sessionValue";\nexport function SessionProvider({ children }: { children?: ReactNode }) { return <SessionContext.Provider value={{ user: "Rina" }}>{children}</SessionContext.Provider>; }\n',
    "src/hooks/useSession.ts": 'import { useContext as readContext } from "react";\nimport { SessionContext } from "../context/sessionValue";\nexport const useSession = () => readContext(SessionContext)!;\n',
    "src/context/LayoutContext.tsx": 'import { createContext, useContext, type ReactNode } from "react";\nimport { useSession } from "../hooks/useSession";\nconst LayoutContext = createContext<{ title: string } | undefined>(undefined);\nexport const useLayout = () => useContext(LayoutContext)!;\nexport function LayoutProvider({ children }: { children?: ReactNode }) { const { user } = useSession(); return <LayoutContext.Provider value={{ title: `Desk of ${user}` }}>{children}</LayoutContext.Provider>; }\n',
    "src/components/Toolbar.tsx": 'import { useLayout } from "../context/LayoutContext";\nexport default function Toolbar() { const { title } = useLayout(); return <p>{title}</p>; }\n',
    "src/screens/Desk.tsx": 'import Toolbar from "../components/Toolbar";\nexport default function Desk() { return <main><h1>Desk</h1><Toolbar /></main>; }\n',
  };
  Object.assign(APP, extra);
  try { await openDesk(page); } finally { for (const file of Object.keys(extra)) delete APP[file]; }
  await openComponent(page, "screens", "Desk");
  await expect(canvas(page).getByText("Desk of Rina")).toBeVisible();
});

test("a click right after an edit still selects the clicked object", async ({ page }) => {
  await openDesk(page);
  await openComponent(page, "screens", "Customers");
  await canvas(page).getByRole("heading").click();
  await changeText(page, "Clients", 1);
  await canvas(page).getByRole("button", { name: "Search" }).click();
  await expect(page.getByLabel("Text content")).toHaveValue("Search");
});
