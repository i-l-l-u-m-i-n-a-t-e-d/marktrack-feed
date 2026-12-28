"use client";
import { useActionState } from "react";
import { z } from "zod";
import { signIn, signUp, type AuthFailure } from "@/lib/auth/client";
import { safeReturnTo } from "@/lib/auth/return-to";

const signInSchema = z.object({ email: z.email("Enter a valid email address."), password: z.string().min(1, "Enter your password.") });
const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(60, "Use at most 60 characters."),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/, "Use 3 to 24 letters, digits or underscores."),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use at most 128 characters."),
});

interface State { fields: Record<string, string>; form: string | null; values: Record<string, string> }
const FIELD_OF: Record<string, string> = { USERNAME: "username", USER_ALREADY: "email", INVALID_USERNAME: "username", INVALID_EMAIL: "email", PASSWORD: "password" };

function place(failure: AuthFailure): Pick<State, "fields" | "form"> {
  if (failure.code === "INVALID_EMAIL_OR_PASSWORD") return { fields: {}, form: failure.message };
  const field = Object.entries(FIELD_OF).find(([prefix]) => failure.code.startsWith(prefix))?.[1];
  return field ? { fields: { [field]: failure.message }, form: null } : { fields: {}, form: failure.message };
}

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next: string }) {
  const [state, submit, pending] = useActionState<State, FormData>(async (_previous, data) => {
    const values = Object.fromEntries([...data].map(([key, value]) => [key, String(value)]));
    const parsed = (mode === "login" ? signInSchema : signUpSchema).safeParse(values);
    if (!parsed.success) return { values, form: null, fields: Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message]).reverse()) };
    const failure = mode === "login" ? await signIn(parsed.data as z.infer<typeof signInSchema>) : await signUp(parsed.data as z.infer<typeof signUpSchema>);
    if (failure) return { values, ...place(failure) };
    // A full page load, so nothing rendered for a guest survives.
    window.location.assign(safeReturnTo(next));
    return new Promise<State>(() => {}); // stay pending until the browser leaves
  }, { fields: {}, form: null, values: {} });

  const field = (name: string, label: string, props: React.ComponentProps<"input">) => (
    <p>
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} defaultValue={state.values[name]} aria-invalid={!!state.fields[name]} aria-describedby={state.fields[name] ? `${name}-error` : undefined} {...props} />
      {state.fields[name] && <span id={`${name}-error`}>{state.fields[name]}</span>}
    </p>
  );
  return (
    <form action={submit} noValidate>
      {mode === "signup" && field("name", "Name", { autoComplete: "name" })}
      {mode === "signup" && field("username", "Username", { autoComplete: "username", autoCapitalize: "none", spellCheck: false })}
      {field("email", "Email", { type: "email", autoComplete: "email" })}
      {field("password", "Password", { type: "password", autoComplete: mode === "login" ? "current-password" : "new-password" })}
      {state.form && <p role="alert">{state.form}</p>}
      <button disabled={pending}>{mode === "login" ? "Log in" : "Create account"}</button>
    </form>
  );
}
