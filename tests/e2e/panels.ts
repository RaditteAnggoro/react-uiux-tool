import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";

const panel = (page: Page, side: "left" | "right") => page.locator(`.ui-panel.${side}`);

/** Opens a tab of a side panel, also when the left panel is folded to its icons. */
export async function openTab(page: Page, side: "left" | "right", name: string) {
  const tabs = panel(page, side).locator(".ui-tabs");
  await tabs.getByRole("tab", { name, exact: true }).or(tabs.getByRole("button", { name, exact: true })).click();
  await expect(tabs.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
}

/** A section of a side panel, opened when it is folded. */
export async function openSection(page: Page, name: string): Promise<Locator> {
  const section = page.locator(".ui-section").filter({ has: page.getByRole("heading", { name, exact: true }) });
  const toggle = section.getByRole("heading", { name, exact: true }).getByRole("button");
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  return section;
}

/** Opens a report file from the start page through its folder. */
export async function openReportFile(page: Page, file: string) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const origin = new URL(page.url()).origin;
  const session = (await (await page.request.get("/api/session")).json()) as { token: string };
  const response = await page.request.post("/api/reports/root", { headers: { origin, "x-uiux-token": session.token }, data: { path: path.dirname(file) } });
  expect(response.ok()).toBe(true);
  await page.getByRole("button", { name: /Report Studio/ }).click();
  await page.getByRole("dialog", { name: "How do you want to start?" }).getByRole("button", { name: /Open existing report/i }).click();
  await page.locator(".rs-files button").filter({ hasText: path.basename(file) }).first().click();
}
