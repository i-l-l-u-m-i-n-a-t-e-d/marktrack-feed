"use client";
import { loadPage } from "@/lib/client-api";
import { useActionState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
