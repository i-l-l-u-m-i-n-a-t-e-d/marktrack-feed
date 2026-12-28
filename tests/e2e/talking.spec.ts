import { expect, test } from "@playwright/test";
import { logIn, newPerson, newPost, open, type Person } from "./helpers";

let ann: Person, bob: Person;
test.beforeAll(async ({ baseURL }) => { [ann, bob] = await Promise.all([newPerson(baseURL!, "Ann Writer"), newPerson(baseURL!, "Bob Editor")]); });

test("comment, reply, correct, delete and take it back @phone", async ({ page }) => {
  const post = await newPost(ann);
  await ann.api.post(`/api/posts/${post.id}/comments`, { data: { body: "What about the second line?", parentId: null, postVersion: 1 } });
  await logIn(page, bob);
  await open(page, `/?post=${post.id}`);
  const card = page.getByRole("article", { name: post.title }).first();
  await card.getByRole("button", { name: "Comments: 1" }).click();
  const question = page.getByRole("article", { name: "Comment by Ann Writer" });
  await question.getByRole("button", { name: "Reply" }).click();
  await page.getByLabel("Reply to Ann").fill("It *stays*.");
  await page.getByRole("button", { name: "Reply", exact: true }).last().click();
  const answer = page.getByRole("article", { name: "Comment by Bob Editor" });
  await expect(answer).toContainText("It stays.");
  await expect(answer.getByRole("button", { name: "Edit" })).toBeVisible();
  await expect(question.getByRole("button", { name: "Edit" })).toHaveCount(0); // a comment belongs to its author

  await expect.poll(async () => (await (await ann.api.get(`/api/posts/${post.id}`)).json()).commentCount).toBe(2);
  await answer.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit your comment").fill("It goes.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(answer).toContainText("It goes.");
  await expect.poll(async () => JSON.stringify(await (await ann.api.get(`/api/posts/${post.id}/comments`)).json())).toContain("It goes.");
  await answer.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("It goes.")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(answer).toContainText("It goes.");
  await expect.poll(async () => (await (await ann.api.get(`/api/posts/${post.id}`)).json()).commentCount).toBe(2);
});

test("a comment that could not be sent comes back to the form", async ({ page, context }) => {
  const post = await newPost(ann);
  await logIn(page, bob);
  await open(page, `/?post=${post.id}&tab=comments`);
  await expect(page.getByText("No comments yet.")).toBeVisible();
  await page.getByLabel("Add a comment").fill("Written on a train.");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(page.getByText("Your comment was not posted")).toBeVisible();
  await expect(page.getByLabel("Add a comment")).toHaveValue("Written on a train.");
});

test("fast clicking ends in the state that is shown @phone", async ({ page }) => {
  const post = await newPost(ann);
  await logIn(page, bob);
  await open(page, `/?post=${post.id}`);
  const card = page.getByRole("article", { name: post.title }).first();
  const mine = async () => (await (await bob.api.get(`/api/posts/${post.id}`)).json()).reactions.find((r: { kind: string }) => r.kind === "exemplary").mine;
  await card.getByRole("button", { name: "React", exact: true }).click();
  await page.getByRole("button", { name: /^Exemplary/ }).last().click();
  const chip = card.getByRole("button", { name: /^Exemplary, 1/ });
  await page.keyboard.press("Escape");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  for (let i = 0; i < 4; i++) await card.getByRole("button", { name: /^(Exemplary|React)/ }).first().evaluate((b) => (b as HTMLElement).click());
  await page.keyboard.press("Escape");
  const shown = await card.getByRole("button", { name: /^Exemplary/ }).count();
  await expect.poll(mine).toBe(shown ? 1 : null);
  await page.reload();
  await expect(card.getByRole("button", { name: /^Exemplary, 1/ })).toHaveCount(shown);
});

test("a reaction stays with the version it was given to", async ({ page }) => {
  const post = await newPost(ann, "First text.");
  await bob.api.put(`/api/posts/${post.id}/reactions/exemplary`, { data: { version: 1 } });
  await ann.api.patch(`/api/posts/${post.id}`, { data: { title: post.title, body: "Second text.", expectedVersion: 1 } });
  await logIn(page, bob);
  await open(page, `/?post=${post.id}`);
  const card = page.getByRole("article", { name: post.title }).first();
  await card.getByRole("button", { name: "React, or see who reacted" }).click();
  await expect(page.getByText("This reaction was to an earlier version.")).toBeVisible();
  await page.getByRole("button", { name: "See what changed" }).click();
  await expect(page.locator("ins").first()).toContainText("Second");
});
