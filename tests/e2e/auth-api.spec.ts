import { expect, request, test } from "@playwright/test";
import { newPerson, PASSWORD, randomAddress } from "./helpers";

const visitor = (baseURL: string, address = randomAddress()) =>
  request.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL).origin, "x-nf-client-connection-ip": address } });

test("the eleventh wrong password in a minute is refused, and only for that address", async ({ baseURL }) => {
  test.skip(!!process.env.E2E_BASE_URL, "Netlify sets the address itself; see preview.spec.ts");
  const person = await newPerson(baseURL!);
  const attacker = await visitor(baseURL!);
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) statuses.push((await attacker.post("/api/auth/sign-in/email", { data: { email: person.email, password: `wrong-${i}` } })).status());
  expect(statuses).toEqual([...Array(10).fill(401), 429]);
  const refused = await attacker.post("/api/auth/sign-in/email", { data: { email: person.email, password: PASSWORD } });
  expect(refused.status()).toBe(429);
  expect(Number(refused.headers()["x-retry-after"])).toBeGreaterThan(0);
  const other = await visitor(baseURL!);
  expect((await other.post("/api/auth/sign-in/email", { data: { email: person.email, password: PASSWORD } })).status()).toBe(200);
});

test("all other account routes are closed, also for a signed-in person", async ({ baseURL }) => {
  const { api } = await newPerson(baseURL!);
  const closed = [
    "/list-sessions", "/get-session", "/update-session", "/revoke-session", "/revoke-sessions", "/revoke-other-sessions", "/change-password", "/change-email",
    "/update-user", "/delete-user", "/delete-user/callback", "/request-password-reset", "/reset-password", "/reset-password/abc", "/verify-password",
    "/list-accounts", "/account-info", "/link-social", "/unlink-account", "/get-access-token", "/refresh-token", "/sign-in/username", "/sign-in/social",
    "/is-username-available", "/send-verification-email", "/verify-email", "/callback/github", "/error", "/ok", "/sign-in/email/", "/SIGN-IN/email", "/set-password",
  ];
  const statuses = await Promise.all(closed.flatMap((path) => [api.get(`/api/auth${path}`, { maxRedirects: 0 }), api.post(`/api/auth${path}`, { data: {}, maxRedirects: 0 })]));
  // Next.js answers a trailing slash with a redirect to the same path without it.
  for (const response of statuses) expect([404, 308], response.url()).toContain(response.status());
});

test("sign-up refuses reserved and malformed usernames and ignores pictures", async ({ baseURL }) => {
  const api = await visitor(baseURL!);
  const base = { name: "Someone", password: PASSWORD };
  const attempt = (username: string | undefined, extra = {}) => api.post("/api/auth/sign-up/email", { data: { ...base, email: `x${Math.random()}@example.test`, username, ...extra } });
  expect((await attempt("admin")).status()).toBe(400);
  expect((await attempt("no.dots")).status()).toBe(400);
  expect((await attempt(undefined)).status()).toBe(400);
  const username = `pic_${Math.random().toString(36).slice(2, 10)}`;
  const response = await attempt(username, { image: "https://example.test/a.png" });
  expect(response.status()).toBe(200);
  expect((await response.json()).user.image).toBeNull();
});

test("a request from another site cannot sign in or write", async ({ baseURL }) => {
  const person = await newPerson(baseURL!);
  const headers = { Origin: "https://evil.example" };
  expect((await person.api.post("/api/auth/sign-in/email", { headers, data: { email: person.email, password: PASSWORD } })).status()).toBe(403);
  expect((await person.api.post("/api/posts", { headers, data: { title: null, body: "Hi" } })).status()).toBe(403);
});
