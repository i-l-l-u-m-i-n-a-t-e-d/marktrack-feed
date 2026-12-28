import { randomUUID } from "node:crypto";
import { request, type APIRequestContext, type Page } from "@playwright/test";

/** Every simulated visitor gets an address of their own, so tests never use up each other's sign-in limit. */
export const randomAddress = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join(".")}`;

export const PASSWORD = "correct-horse-battery";

export interface Person { api: APIRequestContext; username: string; name: string; email: string }

/** Signs up a fresh account and returns a client that is logged in as it. */
export async function newPerson(baseURL: string, name = "Test Person"): Promise<Person> {
  const username = `t_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const email = `${username}@example.test`;
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL).origin, "x-nf-client-connection-ip": randomAddress() } });
  const response = await api.post("/api/auth/sign-up/email", { data: { name, username, email, password: PASSWORD } });
  if (!response.ok()) throw new Error(`Sign-up failed: ${response.status()} ${await response.text()}`);
  return { api, username, name, email };
}

/** Opens the page as this person. The browser keeps the simulated address too. */
export async function logIn(page: Page, person: Person) {
  await page.context().addCookies((await person.api.storageState()).cookies);
}

/** A post written through the API, ready for a test to work on. */
export async function newPost(person: Person, body = "The first line.\n\nThe second line.", title = `Post ${randomUUID().slice(0, 8)}`) {
  const response = await person.api.post("/api/posts", { data: { title, body } });
  if (!response.ok()) throw new Error(`Post failed: ${response.status()} ${await response.text()}`);
  return { ...(await response.json()) as { id: string; version: number }, title };
}

/** Next hydrates the page after showing it. Clicks before that would be lost only in a test. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForFunction(() => Object.keys(document.querySelector("main") ?? {}).some((key) => key.startsWith("__react")));
}
