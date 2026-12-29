"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn, signUp, type AuthFailure } from "@/lib/auth/client";
import { safeReturnTo } from "@/lib/auth/return-to";
import { loadPage } from "@/lib/client-api";

// The server decides. These checks only answer sooner, so they stay small enough not to need a library.
const EMAIL = [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."] as const;
const RULES = {
  login: { email: EMAIL, password: [/./, "Enter your password."] },
  signup: {
    name: [/^.{1,60}$/, "Enter your name, up to 60 characters."],
    username: [/^[a-z0-9_]{3,24}$/, "Use 3 to 24 letters, digits or underscores."],
    email: EMAIL,
    password: [/^.{8,128}$/, "Use 8 to 128 characters."],
  },
} as const;

interface State { fields: Record<string, string>; form: string | null; values: Record<string, string> }
const FIELD_OF: Record<string, string> = { USERNAME: "username", USER_ALREADY: "email", INVALID_USERNAME: "username", INVALID_EMAIL: "email", PASSWORD: "password" };

function place(failure: AuthFailure): Pick<State, "fields" | "form"> {
  if (failure.code === "INVALID_EMAIL_OR_PASSWORD") return { fields: {}, form: failure.message };
  const field = Object.entries(FIELD_OF).find(([prefix]) => failure.code.startsWith(prefix))?.[1];
  return field ? { fields: { [field]: failure.message }, form: null } : { fields: {}, form: failure.message };
}

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next: string }) {
  const [state, submit, pending] = useActionState<State, FormData>(async (_previous, data) => {
    const values: Record<string, string> = Object.fromEntries([...data].map(([key, value]) => [key, String(value)]));
    const { name = "", username = "", email = "", password = "" } = values;
    const sent = { name: name.trim(), username: username.trim().toLowerCase(), email: email.trim(), password };
    const fields = Object.fromEntries(Object.entries(RULES[mode]).filter(([key, [rule]]) => !rule.test(sent[key as keyof typeof sent])).map(([key, [, message]]) => [key, message]));
    if (Object.keys(fields).length) return { values, form: null, fields };
    const failure = mode === "login" ? await signIn({ email: sent.email, password }) : await signUp(sent);
    if (failure) return { values, ...place(failure) };
    loadPage(safeReturnTo(next));
    return new Promise<State>(() => {}); // stay pending until the browser leaves
  }, { fields: {}, form: null, values: {} });

  const field = (name: string, label: string, props: React.ComponentProps<"input"> & { hint?: string }) => {
    const { hint, ...input } = props, error = state.fields[name];
    return (
      <div>
        <label htmlFor={name} className="mb-1.5 block font-medium">{label}</label>
        <Input id={name} name={name} defaultValue={state.values[name]} aria-invalid={!!error} aria-describedby={error || hint ? `${name}-note` : undefined} {...input} />
        {(error || hint) && <p id={`${name}-note`} className={error ? "mt-1.5 text-meta text-destructive" : "mt-1.5 text-meta text-muted-foreground"}>{error ?? hint}</p>}
      </div>
    );
  };
  return (
    <form action={submit} noValidate className="grid gap-5">
      {mode === "signup" && field("name", "Name", { autoComplete: "name" })}
      {mode === "signup" && field("username", "Username", { autoComplete: "username", autoCapitalize: "none", spellCheck: false, hint: "Signs your edits. Letters, digits and underscores." })}
      {field("email", "Email", { type: "email", autoComplete: "email" })}
      {field("password", "Password", { type: "password", autoComplete: mode === "login" ? "current-password" : "new-password", hint: mode === "signup" ? "At least 8 characters." : undefined })}
      {state.form && <p role="alert" className="rounded-md bg-destructive-subtle px-3 py-2 text-destructive-subtle-fg">{state.form}</p>}
      <Button type="submit" className="h-10 w-full" disabled={pending}>{pending ? "One moment…" : mode === "login" ? "Log in" : "Create account"}</Button>
    </form>
  );
}
