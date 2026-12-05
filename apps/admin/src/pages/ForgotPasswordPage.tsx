import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useHref } from "react-router";
import { Banner, Button, TextField } from "@kcom/ui";
import { requestPasswordReset } from "../auth/api";
import { AuthCard } from "./AuthCard";

const messages = {
  "rate-limited": "Too many requests. Please wait a while and try again.",
  error: "We couldn’t reach the server. Please try again.",
} as const;

/** Asks for an email and sends a reset link, without saying whether the account exists. */
export function ForgotPasswordPage() {
  const resetHref = useHref("/reset-password");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setError(null);
    const result = await requestPasswordReset(
      email,
      new URL(resetHref, window.location.origin).toString(),
    );
    setBusy(false);
    if (result.ok) setSentTo(email);
    else setError(messages[result.reason]);
  }

  if (sentTo)
    return (
      <AuthCard title="Check your email">
        <p className="kc-admin-signin__lead">
          If <strong>{sentTo}</strong> has an account, we’ve sent it a link to reset the password.
          The link is valid for one hour.
        </p>
        <p className="kc-admin-signin__foot">
          <Link to="/sign-in">Back to sign in</Link>
        </p>
      </AuthCard>
    );

  return (
    <AuthCard title="Reset your password" onSubmit={onSubmit}>
      <p className="kc-admin-signin__lead">
        Enter the email you sign in with and we’ll send you a link to choose a new password.
      </p>
      {error && <Banner variant="danger">{error}</Banner>}
      <TextField label="Email address" name="email" type="email" autoComplete="username" required />
      <Button type="submit" size="lg" loading={busy}>
        Send reset link
      </Button>
      <p className="kc-admin-signin__foot">
        <Link to="/sign-in">Back to sign in</Link>
      </p>
    </AuthCard>
  );
}
