import { expect, request, test } from "@playwright/test";
import { newPerson } from "./helpers";

test("anyone can edit and trash someone else's post, and it stays signed and reversible", async ({ baseURL }) => {
  const [ann, ben] = await Promise.all([newPerson(baseURL!, "Ann"), newPerson(baseURL!, "Ben")]);
  const created = await (await ann.api.post("/api/posts", { data: { title: "Tap water", body: "Free tap water." } })).json();
  expect(created).toMatchObject({ version: 1, author: { username: ann.username }, coEditorCount: 0 });

  const edited = await ben.api.patch(`/api/posts/${created.id}`, { data: { title: "Tap water", body: "Free tap water, everywhere.", expectedVersion: 1, summary: "Scope" } });
  expect(await edited.json()).toMatchObject({ version: 2, coEditorCount: 1, author: { username: ann.username }, lastEdit: { editor: { username: ben.username }, summary: "Scope" } });

  const late = await ann.api.patch(`/api/posts/${created.id}`, { data: { title: "Tap water", body: "Another idea.", expectedVersion: 1 } });
  expect(late.status()).toBe(409);
  expect((await late.json()).error).toMatchObject({ code: "EDIT_CONFLICT", data: { base: { versionNumber: 1 }, current: { versionNumber: 2, bodyMarkdown: "Free tap water, everywhere." } } });

  expect(await (await ben.api.delete(`/api/posts/${created.id}`, { data: { reason: "Off topic" } })).json()).toMatchObject({ trashed: { by: { username: ben.username }, reason: "Off topic" } });
  expect(await (await ann.api.post(`/api/posts/${created.id}/restore`)).json()).toMatchObject({ trashed: null, version: 2 });
  expect(await (await ann.api.post(`/api/posts/${created.id}/revert`, { data: { expectedVersion: 2, toVersion: 1 } })).json()).toMatchObject({ version: 3, bodyMarkdown: "Free tap water." });
});

test("two saves at the same moment: one wins, the other gets both texts", async ({ baseURL }) => {
  const [ann, ben] = await Promise.all([newPerson(baseURL!), newPerson(baseURL!)]);
  const post = await (await ann.api.post("/api/posts", { data: { title: null, body: "Start" } })).json();
  const save = (api: typeof ann.api, body: string) => api.patch(`/api/posts/${post.id}`, { data: { title: null, body, expectedVersion: 1 } });
  const results = await Promise.all([save(ann.api, "From Ann"), save(ben.api, "From Ben")]);
  expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect((await results.find((r) => r.status() === 409)!.json()).error.data.base.bodyMarkdown).toBe("Start");
});

test("text only: pictures, HTML and unsafe links are refused by the server", async ({ baseURL }) => {
  const { api } = await newPerson(baseURL!);
  const post = await (await api.post("/api/posts", { data: { title: "T", body: "Text" } })).json();
  const cases: [string, string][] = [["![a](https://x.test/a.png)", "IMAGE"], ["Hi <img src=x onerror=alert(1)>", "HTML"], ["[x](javascript:alert(1))", "UNSAFE_LINK"], ["  ", "EMPTY"]];
  for (const [body, code] of cases) {
    for (const response of [await api.post("/api/posts", { data: { title: null, body } }), await api.patch(`/api/posts/${post.id}`, { data: { title: null, body, expectedVersion: 1 } })]) {
      expect(response.status()).toBe(422);
      expect((await response.json()).error.data.issues[0].code).toBe(code);
    }
  }
});

test("guests can read but not write, and bad input never crashes the server", async ({ baseURL }) => {
  const guest = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL!).origin } });
  expect((await guest.get("/api/feed")).status()).toBe(200);
  expect((await guest.post("/api/posts", { data: { title: null, body: "Hi" } })).status()).toBe(401);
  expect((await guest.get("/api/feed?view=nope")).status()).toBe(422);
  expect((await guest.get("/api/feed?cursor=nope")).status()).toBe(422);
  expect((await guest.get("/api/feed?q=%22%29%20%26%20or")).status()).toBe(200);
  expect((await guest.get("/api/posts/not-an-id")).status()).toBe(404);
  const { api } = await newPerson(baseURL!);
  expect((await api.post("/api/posts", { headers: { "Content-Type": "application/json" }, data: Buffer.from("{oops") })).status()).toBe(422);
  const post = await (await api.post("/api/posts", { data: { title: null, body: "Hi" } })).json();
  expect((await api.post(`/api/posts/${post.id}/revert`, { data: { expectedVersion: 1, toVersion: 99 } })).status()).toBe(422);
});

test("nothing private leaves the server", async ({ baseURL }) => {
  const { api, email } = await newPerson(baseURL!);
  await api.post("/api/posts", { data: { title: "Privacy", body: "Check" } });
  for (const path of ["/api/feed", "/", "/login"]) {
    const text = await (await api.get(path)).text();
    expect(text).not.toContain(email);
    expect(text).not.toMatch(/ipAddress|userAgent|ip_address|session_token/);
  }
});
