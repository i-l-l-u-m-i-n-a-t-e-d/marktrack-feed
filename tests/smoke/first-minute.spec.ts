import { expect, test } from "@playwright/test";
import { open } from "../e2e/helpers";

// What a visitor does in the first minute, on the live site. It leaves a comment, a reaction and an edit behind,
// so `scripts/restore.ts` runs afterwards.
test("read, log in, react, comment, edit, look at history, visit a profile, log out", async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(e.message));

  // Netlify lays its own toolbar over previews, on a phone right over the save button. The live site does not have it.
  await page.route("**/.netlify/scripts/cdp", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));

  const start = Date.now();
  await open(page, "/");
  const card = page.getByRole("article").first();
  await expect(card).toBeVisible();
  console.log(`first post visible after ${Date.now() - start} ms`);
  const title = (await card.getByRole("heading").first().innerText()).trim();
  const post = page.getByRole("article", { name: title }).first();

  await page.getByRole("link", { name: "Log in" }).first().click();
  await page.getByRole("button", { name: "Continue as David Okafor" }).click();
  await expect(page.getByRole("button", { name: isMobile ? "Account: David Okafor" : "Log out" })).toBeVisible();

  await post.getByRole("button", { name: /^React/ }).click();
  await page.getByRole("button", { name: /^Well-sourced/ }).last().click();
  await page.keyboard.press("Escape");
  await expect(post.getByRole("button", { name: /^Well-sourced, \d/ })).toHaveAttribute("aria-pressed", "true");

  await post.getByRole("button", { name: /^Comments/ }).click();
  const words = `Checked on ${isMobile ? "a phone" : "a laptop"} at ${new Date().toISOString().slice(11, 19)}.`;
  await page.getByLabel("Add a comment").fill(words);
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(page.getByRole("article", { name: "Comment by David Okafor" }).filter({ hasText: words }).getByRole("button", { name: "Edit" })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).first().click();

  await post.getByRole("button", { name: "Edit", exact: true }).click();
  const text = page.getByLabel("Text", { exact: true });
  await text.fill(`${await text.inputValue()}\n\nAdded from ${isMobile ? "a phone" : "a laptop"}.`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved as v\d+/)).toBeVisible();
  await expect(post).toContainText("Last edited by David Okafor");

  await post.getByRole("button", { name: /open history/ }).click();
  await expect(page.locator("ins").filter({ hasText: "Added from" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).first().click();

  await page.reload();
  await expect(post).toContainText("Added from");
  await post.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/@[a-z0-9_]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  if (isMobile) { await page.getByRole("button", { name: "Account: David Okafor" }).click(); await page.getByRole("menuitem", { name: "Log out" }).click(); }
  else await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
  expect(problems).toEqual([]);
});
