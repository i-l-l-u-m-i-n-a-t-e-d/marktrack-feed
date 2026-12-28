import { randomUUID } from "node:crypto";
import { request, type APIRequestContext } from "@playwright/test";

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
