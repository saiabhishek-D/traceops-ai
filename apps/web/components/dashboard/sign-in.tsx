"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { signIn } from "../../lib/monitoring/client";
import { Button } from "../ui/button";
import { ErrorState } from "./common";
import { useWorkspace } from "./workspace";

export function SignIn() {
  const { refresh } = useWorkspace();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const fields = new FormData(event.currentTarget);
    try {
      await signIn(mode, String(fields.get("email") ?? ""), String(fields.get("password") ?? ""),
        mode === "register" ? String(fields.get("invite") ?? "") : undefined);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Authentication failed.");
    } finally { setBusy(false); }
  }

  return <section className="panel settings-card mx-auto mt-12 max-w-md">
    <h1 className="text-2xl">{mode === "login" ? "Sign in to TraceOps AI" : "Create a workspace account"}</h1>
    <p>Use your account to access your monitors and incident history.</p>
    <form className="monitor-form" onSubmit={submit}>
      <label htmlFor="account-email">Email address</label>
      <input id="account-email" name="email" type="email" className="field" autoComplete="email" maxLength={254} required />
      <label htmlFor="account-password">Password</label>
      <input id="account-password" name="password" type="password" className="field" minLength={12} maxLength={128}
        autoComplete={mode === "login" ? "current-password" : "new-password"} required />
      {mode === "register" && <><label htmlFor="account-invite">Invitation code</label>
        <input id="account-invite" name="invite" type="password" autoComplete="off" className="field" maxLength={256} /></>}
      {error && <ErrorState message={error} />}
      <div className="detail-actions">
        <Button type="submit" variant="primary" disabled={busy}>{mode === "login" ? "Sign in" : "Create account"}</Button>
        <Button disabled={busy} onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>
          {mode === "login" ? "Create an account" : "Use an existing account"}
        </Button>
      </div>
    </form>
    <div className="detail-actions">
      <Link className="text-link" href="/demo">Explore the interactive demo</Link>
      <span className="muted">No account or invitation required.</span>
    </div>
  </section>;
}
