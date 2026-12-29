"use client";

import { useActionState } from "react";
import { login } from "@/actions/auth";
import { C2Page } from "@/components/timetable/c2-chrome";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(login, null);

  return (
    <C2Page courseTitle="Admin Login" idPrefix="admin-login" variant="admin">
      <div className="c2-auth-screen">
        <h1 className="c2-heading-large">Admin Login</h1>
        <p className="c2-auth-copy">Enter the owner passphrase to access the admin dashboard.</p>
        <form className="c2-auth-form" action={formAction}>
          <input type="text" name="username" autoComplete="username" hidden readOnly />
          <div className="c2-form-group">
            <label htmlFor="passphrase" className="c2-form-label">
              Passphrase
            </label>
            <input
              id="passphrase"
              name="passphrase"
              type="password"
              autoComplete="current-password"
              required
              className="c2-input"
            />
          </div>
          {state?.error && <p className="c2-error" role="alert">{state.error}</p>}
          <button type="submit" className="c2-btn c2-btn--primary" disabled={pending}>
            {pending ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </C2Page>
  );
}
