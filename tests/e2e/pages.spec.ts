import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { logIn, newPerson, newPost, open, PASSWORD, randomAddress, type Person } from "./helpers";

let ann: Person, post: { id: string; title: string };
test.beforeAll(async ({ baseURL }) => { ann = await newPerson(baseURL!, "Ann Writer"); post = await newPost(ann); await ann.api.patch(`/api/posts/${post.id}`, { data: { title: post.title, body: "The first line, changed.", expectedVersion: 1 } }); const gone = await newPost(ann); await ann.api.delete(`/api/posts/${gone.id}`, { data: {} }); });

test("sign up, stay signed in, log out, log in @phone", async ({ page, isMobile }) => {
  const username = `t_${Date.now().toString(36)}${isMobile ? "p" : "d"}`;
  await page.setExtraHTTPHeaders({ "x-nf-client-connection-ip": randomAddress() });
  await open(page, `/signup?next=${encodeURIComponent(`/?post=${post.id}`)}`);
  await page.getByLabel("Name", { exact: true }).fill("Zoe New");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(`${username}@example.test`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(new RegExp(`^[^?]*/\\?post=${post.id}`));
  await open(page, `/@${username.toUpperCase()}`);
  await expect(page.getByRole("heading", { name: "Zoe New" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/@${username}$`));
  if (isMobile) { await page.getByRole("button", { name: "Account: Zoe New" }).click(); await page.getByRole("menuitem", { name: "Log out" }).click(); }
  else await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
  await open(page, "/login");
  await page.getByLabel("Email").fill(`${username}@example.test`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/login/);
});

test("too many wrong passwords are stopped and explained", async ({ page }) => {
  const address = randomAddress();
  await page.setExtraHTTPHeaders({ "x-nf-client-connection-ip": address });
  await open(page, "/login");
  const origin = new URL(page.url()).origin;
  for (let i = 0; i < 10; i++) await page.request.post("/api/auth/sign-in/email", { headers: { Origin: origin, "x-nf-client-connection-ip": address }, data: { email: ann.email, password: "wrong-password" } });
  await page.getByLabel("Email").fill(ann.email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText(/Too many attempts. Try again in \d+ seconds?\./);
});

test("a guest can read everything and is asked to log in only to write @phone", async ({ page }) => {
  await open(page, `/?post=${post.id}`);
  await page.getByRole("article", { name: post.title }).getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=.*mode%3Dedit|\/login\?next=.*mode%253Dedit/);
});

for (const path of ["/login", "/signup"]) test(`${path} has a way back to the feed @phone`, async ({ page }) => {
  await open(page, path);
  await page.getByRole("link", { name: "Back to the feed" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("article").first()).toBeVisible();
});

test("the whole feed can be paged without repeats or gaps", async ({ request }) => {
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const url: string = `/api/feed${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`;
    const page = await (await request.get(url)).json();
    seen.push(...page.items.map((p: { id: string }) => p.id));
    cursor = page.nextCursor;
  } while (cursor);
  expect(new Set(seen).size).toBe(seen.length);
  expect(seen).toContain(post.id);
});

const SCREENS: Record<string, () => string> = {
  feed: () => "/", "co-edited": () => "/?view=co-edited", trash: () => "/?view=trash",
  history: () => `/?post=${post.id}&tab=history`, comments: () => `/?post=${post.id}&tab=comments`, editor: () => `/?post=${post.id}&mode=edit`,
  profile: () => `/@${ann.username}`, about: () => "/about", login: () => "/login", signup: () => "/signup",
};
for (const theme of ["light", "dark"] as const) for (const [name, path] of Object.entries(SCREENS)) {
  test(`${name}, ${theme}: accessible and quiet @phone`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`console: ${m.text()}`); });
    page.on("pageerror", (e) => problems.push(`page: ${e.message}`));
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    if (!["login", "signup"].includes(name)) await logIn(page, ann);
    await open(page, path());
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    problems.push(...violations.map((v) => `${v.id} at ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`));
    expect(problems).toEqual([]);
  });
}

// On the free plan Netlify writes a comment into <head> and a script after </html>. React must still accept the page:
// if it does not, it throws away the finished HTML and draws everything again.
test("the page survives what the host adds to it @phone", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  page.on("pageerror", (error) => problems.push(error.message));
  await page.route((url) => url.pathname === "/about", async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(/(<head><meta charSet="utf-8"\/>)/, "$1\n<!-- Hosted\n     somewhere. -->") + "\n<script async data-host></script>";
    expect(html).toContain("Hosted");
    await route.fulfill({ response, body: html });
  });
  await open(page, "/about");
  await expect(page.locator("script[data-host]")).toHaveCount(1);
  expect(problems).toEqual([]);
});
