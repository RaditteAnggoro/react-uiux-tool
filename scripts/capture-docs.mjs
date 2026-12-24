import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { deliveryNote, drawBalloon, newsletter } from "./docs-samples.mjs";

const { buildTemplate, serializeReport } = await import("../dist/reports/index.js");
const projectRoot = process.cwd();
const outputDir = path.join(projectRoot, "docs", "screenshots");
const fixtureRoot = await mkdtemp(path.join(os.tmpdir(), "uiux-docs-fixture-"));
// Keep the pictures out of the recent projects and report folder of whoever runs this.
const homeRoot = await mkdtemp(path.join(os.tmpdir(), "uiux-docs-home-"));
const reportsRoot = path.join(await realpath(homeRoot), "reports");
const port = 41792;
const baseUrl = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  ["dist/cli.js", "--port", String(port), "--no-open"],
  {
    cwd: projectRoot,
    env: { ...process.env, UIUX_NO_OPEN: "1", HOME: homeRoot, USERPROFILE: homeRoot },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  },
);

let serverOutput = "";
server.stdout.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on("data", (chunk) => {
  serverOutput += chunk.toString();
});
server.on("exit", (code, signal) => {
  if (code !== 0 && signal !== "SIGTERM") {
    console.error(`Studio stopped (code ${code}, signal ${signal ?? "none"}).`);
  }
});

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Studio stopped before it was ready.\n${serverOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/session`);
      if (response.ok) return;
    } catch {
      // The local service is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Studio did not start within 30 seconds.\n${serverOutput}`);
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch {
    return chromium.launch();
  }
}

let browser;
try {
  await mkdir(outputDir, { recursive: true });
  await cp(path.join(projectRoot, "fixtures", "demo"), fixtureRoot, {
    recursive: true,
  });
  // Color variables, so that the swatches have something to show.
  const css = path.join(fixtureRoot, "src", "styles.css");
  await writeFile(css, `:root { --brand: #6d5bd0; --brand-soft: #ece9fb; --ink: #1d2433; --success: #1f8a5b; --warning: #d97706; }\n${await readFile(css, "utf8")}`);
  await cp(path.join(projectRoot, "fixtures", "reports", "synthetic"), reportsRoot, { recursive: true });
  const [fixtureReal, homeReal] = await Promise.all([realpath(fixtureRoot), realpath(homeRoot)]);
  await waitForServer();
  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => {
    localStorage.setItem("uiux-language", "en");
    localStorage.setItem("uiux-theme", "light");
  });
  // The system folder dialog cannot be answered from here.
  await page.route("**/api/pick-directory", (route) => route.fulfill({ json: { path: reportsRoot, unavailable: false } }));
  // Published pictures must not show where this computer keeps its files.
  const hidePaths = () => page.evaluate((folders) => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      for (const [folder, shown] of folders) walker.currentNode.data = walker.currentNode.data.replace(folder, shown);
    }
    for (const input of document.querySelectorAll("input")) {
      for (const [folder, shown] of folders) if (input.value.includes(folder)) input.value = input.value.replace(folder, shown);
    }
  }, [[reportsRoot, "/path/to/reports"], [fixtureReal, "/path/to/react-project"], [homeReal, "/path/to/home"]]);
  await page.goto(baseUrl);

  await writeFile(path.join(reportsRoot, "field-notes.report.json"), serializeReport(newsletter(buildTemplate("blank"), await page.evaluate(drawBalloon))));
  await writeFile(path.join(reportsRoot, "invoice.report.json"), serializeReport(buildTemplate("invoice")));
  const minimal = JSON.parse(await readFile(path.join(reportsRoot, "yrf", "minimal.yrf"), "utf8"));
  await writeFile(path.join(reportsRoot, "delivery-note.yrf"), JSON.stringify(deliveryNote(minimal), null, 2));

  await page.addStyleTag({ content: ".recent-section { display: none !important; }" });
  await page.screenshot({
    path: path.join(outputDir, "home.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/home.png");

  await page
    .getByRole("button", { name: /See what the application can do/ })
    .click();
  const guide = page.getByRole("dialog", { name: "Interactive user guide" });
  await guide.waitFor();
  await guide.screenshot({
    path: path.join(outputDir, "user-guide.png"),
  });
  console.log("Captured docs/screenshots/user-guide.png");
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: /New Project/ }).click();
  await page.getByLabel("Parent directory").fill("/path/to/projects");
  await page.screenshot({
    path: path.join(outputDir, "new-project.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/new-project.png");
  await page.getByRole("button", { name: "Back" }).click();

  await page.getByRole("button", { name: /Open Existing Project/ }).click();
  await page.getByLabel("Project directory").fill(fixtureRoot);
  await page.getByRole("button", { name: "Analyze project" }).click();
  await page.locator(".analysis-title code").evaluate((element) => {
    element.textContent = "/path/to/react-project";
  });
  await page.screenshot({
    path: path.join(outputDir, "analysis.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/analysis.png");
  await page.getByRole("button", { name: "Start local preview" }).click();
  // The right panel names the object once the click on the canvas has reached the Studio.
  const selected = (tag) => page.locator(".ui-object-name").filter({ hasText: tag }).waitFor();

  const frame = page.frameLocator('iframe[title="Live preview"]');
  await frame.getByRole("button", { name: "Create project" }).waitFor();
  await page.locator('.frame-shell[aria-busy="false"]').waitFor();
  await frame.getByRole("button", { name: "Create project" }).click();
  await selected("button");
  await page.screenshot({
    path: path.join(outputDir, "canvas-inspector.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/canvas-inspector.png");

  const palettes = page.getByRole("region", { name: "Palettes" });
  await palettes.getByRole("button", { name: "Swatches", exact: true }).click();
  await palettes.getByRole("button", { name: /--brand\b/ }).first().waitFor();
  await page.screenshot({ path: path.join(outputDir, "color-swatches.png"), fullPage: true });
  console.log("Captured docs/screenshots/color-swatches.png");
  await palettes.getByRole("button", { name: "Swatches", exact: true }).click();

  const cards = frame.locator(".stat-card");
  await cards.nth(0).click({ position: { x: 6, y: 6 } });
  await cards.nth(1).click({ position: { x: 6, y: 6 }, modifiers: ["Shift"] });
  await page.getByText("2 objects selected", { exact: true }).waitFor();
  await cards.nth(1).click({ position: { x: 6, y: 6 }, button: "right" });
  await page.getByRole("menu", { name: "Object actions" }).waitFor();
  await page.screenshot({ path: path.join(outputDir, "canvas-actions.png"), fullPage: true });
  console.log("Captured docs/screenshots/canvas-actions.png");
  await page.keyboard.press("Escape");

  await frame.locator(".welcome-section").click({ position: { x: 300, y: 6 } });
  await page.getByRole("tab", { name: "Add", exact: true }).click();
  await page.locator(".component-drop-target.ready").waitFor();
  await page.locator('.frame-shell[aria-busy="false"]').waitFor();
  await frame.getByRole("button", { name: "Create project" }).waitFor();
  await page.screenshot({
    path: path.join(outputDir, "component-palette.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/component-palette.png");

  await page.getByRole("tab", { name: "Layers", exact: true }).click();
  await frame.getByText("Website redesign").click();
  await selected("strong");
  await page.screenshot({
    path: path.join(outputDir, "unsupported.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/unsupported.png");

  await page.getByLabel("Language").selectOption("id");
  await page.screenshot({
    path: path.join(outputDir, "unsupported-id.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/unsupported-id.png");
  await page.getByLabel("Bahasa").selectOption("en");

  await page.getByLabel("Theme").selectOption("dark");
  await page.screenshot({
    path: path.join(outputDir, "dark.png"),
    fullPage: true,
  });
  console.log("Captured docs/screenshots/dark.png");
  await page.getByLabel("Theme").selectOption("light");

  await page.goto(baseUrl);
  await page.getByRole("button", { name: /Report Studio/ }).click();
  await page.getByRole("dialog").waitFor();
  await hidePaths();
  await page.screenshot({ path: path.join(outputDir, "report-start.png"), fullPage: true });
  console.log("Captured docs/screenshots/report-start.png");
  await page.getByRole("dialog").getByRole("button", { name: "Open existing report" }).click();
  const openReport = async (name, ready) => {
    await page.getByRole("tab", { name: "Files", exact: true }).click().catch(() => undefined);
    await page.locator(".rs-files button").filter({ hasText: name }).first().click();
    await page.locator(ready).first().waitFor();
  };
  const shot = async (name) => {
    await hidePaths();
    await page.screenshot({ path: path.join(outputDir, name), fullPage: true });
    console.log(`Captured docs/screenshots/${name}`);
  };
  await openReport("invoice.report.json", ".rs-page");
  await page.locator(".rs-el").filter({ hasText: /^INVOICE$/ }).first().click();
  await shot("report-studio.png");

  await openReport("field-notes.report.json", '.rs-el[data-id="balloon"]');
  await page.locator('.rs-el[data-id="balloon"]').click();
  await page.getByRole("button", { name: "Follow the image" }).click();
  await page.getByRole("button", { name: "Edit outline" }).click();
  await page.locator(".rs-outline-point").first().waitFor();
  await page.getByRole("heading", { name: "Text around object" }).evaluate((node) => node.scrollIntoView({ block: "start" }));
  await shot("report-text-wrap.png");
  await page.locator(".rs-bar").getByRole("button", { name: "Save", exact: true }).click();
  await page.locator(".rs-dirty").filter({ hasText: "Saved" }).waitFor();

  await openReport("delivery-note.yrf", ".yrf-page");
  await page.locator(".yrf-object").filter({ hasText: "Example Trading Ltd" }).first().click();
  await shot("report-yrf.png");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    if (process.platform === "win32") server.kill("SIGTERM");
    else process.kill(-server.pid, "SIGTERM");
  }
  await rm(fixtureRoot, { recursive: true, force: true });
  await rm(homeRoot, { recursive: true, force: true });
}
