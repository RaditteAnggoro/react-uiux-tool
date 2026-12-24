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
