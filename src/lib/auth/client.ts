"use client";
// Talks to /api/auth from the browser. Going through auth.api on the server would skip the sign-in limit.

export interface AuthFailure { code: string; message: string; retryAfter: number | null }

async function post(path: string, body: object): Promise<AuthFailure | null> {
  try {
    const response = await fetch(`/api/auth${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (response.ok) return null;
    const data = await response.json().catch(() => null);
    const retryAfter = Number(response.headers.get("X-Retry-After")) || null;
    if (response.status === 429) return { code: "RATE_LIMITED", message: `Too many attempts. Try again in ${retryAfter ?? 60} seconds.`, retryAfter };
    return { code: data?.code ?? "SERVER_ERROR", message: MESSAGES[data?.code] ?? "Something went wrong. Try again.", retryAfter: null };
  } catch {
    return { code: "OFFLINE", message: "No connection. Check your network and try again.", retryAfter: null };
  }
}

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Wrong email or password.",
  INVALID_EMAIL: "Enter a valid email address.",
  USER_ALREADY_EXISTS: "An account with this email already exists.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "An account with this email already exists.",
  USERNAME_IS_ALREADY_TAKEN: "This username is taken.",
  INVALID_USERNAME: "This username is not available.",
  USERNAME_TOO_SHORT: "Use at least 3 characters.",
  USERNAME_TOO_LONG: "Use at most 24 characters.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters.",
  PASSWORD_TOO_LONG: "Use at most 128 characters.",
};

export const signIn = (input: { email: string; password: string }) => post("/sign-in/email", input);
export const signUp = (input: { name: string; username: string; email: string; password: string }) => post("/sign-up/email", input);
export const signOut = () => post("/sign-out", {});
