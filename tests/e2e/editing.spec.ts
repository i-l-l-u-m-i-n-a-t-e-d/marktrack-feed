import { expect, test } from "@playwright/test";
import { logIn, newPerson, newPost, open, type Person } from "./helpers";

let ann: Person, bob: Person;
test.beforeAll(async ({ baseURL }) => { [ann, bob] = await Promise.all([newPerson(baseURL!, "Ann Writer"), newPerson(baseURL!, "Bob Editor")]); });

test("anyone can edit someone else's post, and the change is signed and can be undone @phone", async ({ page }) => {
  const post = await newPost(ann, "The are shimmed.");
  await logIn(page, bob);
  await open(page, `/?post=${post.id}`);
  const card = page.getByRole("article", { name: post.title });
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Text", { exact: true }).fill("They are shimmed.");
  await page.getByLabel("What did you change?").fill("Fixed a typo");
  await page.getByRole("tab", { name: "Changes" }).click();
  await expect(page.getByRole("tabpanel").locator("ins").first()).toContainText("They");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByText("Saved as v2")).toBeVisible();
  await expect(card).toContainText("They are shimmed.");
  await expect(card).toContainText("Last edited by Bob Editor");
  await expect(card).toContainText("Fixed a typo");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card).toContainText("The are shimmed.");
  await expect(card.getByRole("button", { name: /^v3,/ })).toBeVisible();
});

test("a new post appears on top of the feed @phone", async ({ page }) => {
  await logIn(page, ann);
  await open(page, "/");
  await page.getByRole("button", { name: "New post" }).or(page.getByRole("link", { name: "New post" })).first().click();
  await page.getByLabel(/^Title/).fill("Written in a test");
  await page.getByLabel("Text", { exact: true }).fill("Some **bold** text.");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText("Posted", { exact: true })).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("Written in a test");
  await expect(page.getByRole("article").first().locator("strong")).toHaveText("bold");
});

test("changes to different paragraphs are merged", async ({ page }) => {
  const post = await newPost(ann, "One.\n\nTwo.\n\nThree.");
  await logIn(page, bob);
  await open(page, `/?post=${post.id}&mode=edit`);
  await page.getByLabel("Text", { exact: true }).fill("One.\n\nTwo.\n\nThree, by Bob.");
  await ann.api.patch(`/api/posts/${post.id}`, { data: { title: post.title, body: "One, by Ann.\n\nTwo.\n\nThree.", expectedVersion: 1 } });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Merged with Ann’s changes. Review and save.")).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  const card = page.getByRole("article", { name: post.title });
  await expect(card).toContainText("One, by Ann.");
  await expect(card).toContainText("Three, by Bob.");
});

test("two changes to the same line never lose a word @phone", async ({ page }) => {
  const post = await newPost(ann, "Shared line.");
  await logIn(page, bob);
  await open(page, `/?post=${post.id}&mode=edit`);
  await page.getByLabel("Text", { exact: true }).fill("Bob's line.");
  await ann.api.patch(`/api/posts/${post.id}`, { data: { title: post.title, body: "Ann's line.", expectedVersion: 1 } });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Ann changed the same lines" })).toBeVisible();
  await expect(page.getByText("Ann's line.")).toBeVisible();
  await page.getByRole("radio", { name: /Keep mine/ }).check();
  await page.getByRole("button", { name: "Continue editing" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved as v3")).toBeVisible();
  const saved = await (await ann.api.get(`/api/posts/${post.id}/versions/2`)).json();
  expect(saved.body).toBe("Ann's line.");
});

test("images are refused in the editor, whichever way they come", async ({ page }) => {
  await logIn(page, ann);
  await open(page, "/?mode=new");
  const text = page.getByLabel("Text", { exact: true });
  await text.evaluate((field) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(8)], "cat.png", { type: "image/png" }));
    field.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole("status").filter({ hasText: /text/i })).toBeVisible();
  await expect(text).toHaveValue("");
  await text.fill("Look: ![cat](https://example.test/cat.png)");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /image/i })).toBeVisible();
  await expect(text).toHaveValue(/!\[cat\]/);
});

test("text survives a lost session, a reload and closing the editor", async ({ page, context }) => {
  const post = await newPost(ann);
  await logIn(page, bob);
  await open(page, `/?post=${post.id}&mode=edit`);
  await page.getByLabel("Text", { exact: true }).fill("Not saved yet.");
  await context.clearCookies();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert").first()).toContainText("Your session ended. Your text is saved in this browser.");
  await logIn(page, bob);
  await open(page, `/?post=${post.id}&mode=edit`);
  await expect(page.getByText("Your unsaved text is back.")).toBeVisible();
  await expect(page.getByLabel("Text", { exact: true })).toHaveValue("Not saved yet.");
});

test("a deleted post can come back from the toast and from Trash @phone", async ({ page }) => {
  const post = await newPost(ann);
  await logIn(page, bob);
  await open(page, `/?post=${post.id}`);
  const card = page.getByRole("article", { name: post.title });
  const toTrash = async (reason: string) => {
    await card.getByRole("button", { name: /^More actions/ }).click();
    await page.getByRole("menuitem", { name: /Trash/ }).click();
    await page.getByRole("dialog").getByRole("textbox").fill(reason);
    await page.getByRole("button", { name: "Move to Trash" }).click();
  };
  await toTrash("By mistake");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await (await ann.api.get(`/api/posts/${post.id}`)).json()).trashed).toBeNull();
  await open(page, `/?post=${post.id}`);
  await toTrash("Not needed");
  await expect(page.getByText(/moved to Trash/i).first()).toBeVisible();
  await open(page, `/?view=trash&q=${encodeURIComponent(post.title)}`);
  await expect(card).toContainText("Bob Editor moved this to Trash");
  await expect(card).toContainText("Not needed");
  await card.getByRole("button", { name: "Restore" }).click();
  await expect.poll(async () => (await (await ann.api.get(`/api/posts/${post.id}`)).json()).trashed).toBeNull();
});
