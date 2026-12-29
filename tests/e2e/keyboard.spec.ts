import { expect, test } from "@playwright/test";
import { logIn, newPerson, newPost, open, type Person } from "./helpers";

let ann: Person;
let first: { id: string; title: string }, second: { id: string; title: string };
test.beforeAll(async ({ baseURL }) => {
  ann = await newPerson(baseURL!, "Ann Writer");
  second = await newPost(ann); first = await newPost(ann);
});
test.beforeEach(async ({ page }) => { await logIn(page, ann); await open(page, "/"); });

test("move between posts and act on them", async ({ page }) => {
  await page.keyboard.press("j");
  const start = await page.evaluate(() => document.activeElement?.getAttribute("data-post"));
  expect(start).toBeTruthy();
  await page.keyboard.press("j");
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-post"))).not.toBe(start);
  await page.keyboard.press("k");
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-post"))).toBe(start);
  await page.keyboard.press("h");
  await expect(page).toHaveURL(new RegExp(`post=${start}.*tab=history`));
  await page.keyboard.press("c");
  await expect(page).toHaveURL(/tab=comments/);
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/tab=/);
  await page.keyboard.press("e");
  await expect(page.getByLabel("Text", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-post"))).toBe(start);
  await page.keyboard.press("g"); await page.keyboard.press("t");
  await expect(page).toHaveURL(/view=trash/);
});

test("typing in a field never triggers a shortcut", async ({ page }) => {
  await open(page, `/?post=${first.id}&tab=comments`);
  for (const field of [page.getByRole("searchbox").first(), page.getByLabel("Add a comment")]) {
    await field.click();
    await page.keyboard.type("jknedc?gt");
    await expect(field).toHaveValue("jknedc?gt");
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/tab=comments/);
});

test("single-key shortcuts can be switched off, the palette stays", async ({ page }) => {
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Use single-key shortcuts" }).uncheck();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("n");
  await page.waitForTimeout(150);
  await expect(page).not.toHaveURL(/mode=new/);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("Escape closes one layer at a time", async ({ page }) => {
  await open(page, `/?post=${first.id}&tab=history`);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/tab=history/);
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/tab=history/);
});

test("the palette finds a post and a command", async ({ page }) => {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(second.title);
  await page.getByRole("option", { name: second.title }).first().click();
  await expect(page).toHaveURL(new RegExp(second.id));
  await page.keyboard.press("Control+k");
  await page.keyboard.type("trash");
  await page.getByRole("option", { name: "Trash", exact: false }).last().click();
  await expect(page).toHaveURL(/view=trash/);
});

test("Ctrl+K closes the palette, opens it from the search field, and inserts a link in the editor", async ({ page }) => {
  const palette = page.getByRole("dialog", { name: "Commands" });
  await page.getByRole("searchbox").first().click();
  await page.keyboard.press("Control+k");
  await expect(palette).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(palette).toHaveCount(0);
  await open(page, "/?mode=new");
  await page.getByLabel("Text", { exact: true }).fill("word");
  await page.getByLabel("Text", { exact: true }).selectText();
  await page.keyboard.press("Control+k");
  await expect(page.getByLabel("Text", { exact: true })).toHaveValue(/\[word\]\(/);
  await expect(palette).toHaveCount(0);
});
