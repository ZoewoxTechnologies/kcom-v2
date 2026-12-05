import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useHref, useSearchParams } from "react-router";
import { Banner, Button, ButtonLink, TextField } from "@kcom/ui";
import { resetPassword } from "../auth/api";
import { AuthCard } from "./AuthCard";

/** Matches the API's minimum. */
export const MIN_PASSWORD_LENGTH = 12;

const tooShort = "That password is too short.";

const messages = {
  "rate-limited": "Too many attempts. Please wait a few minutes and try again.",
  error: "We couldn’t reach the server. Please try again.",
} as const;

/**
 * Where reset and invite links land. The API adds `token`, or `error` when the
 * link has expired or was used; invite links also carry `invite=1`.
 */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("error") ? null : params.get("token");
  const invite = params.get("invite") === "1";
  const signInHref = useHref("/sign-in");
  const forgotHref = useHref("/forgot-password");
  const [state, setState] = useState<"form" | "done" | "invalid">(token ? "form" : "invalid");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFieldError(tooShort);
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await resetPassword(token!, password);
    setBusy(false);
    if (result.ok) setState("done");
    else if (result.reason === "invalid-token") setState("invalid");
    else if (result.reason === "too-short") setFieldError(tooShort);
    else setError(messages[result.reason]);
  }

  if (state === "invalid")
    return (
      <AuthCard title="This link has expired">
        <p className="kc-admin-signin__lead">
          {invite
            ? "Invite links work once and expire after an hour. Request a new link below, or ask an admin to resend your invite."
            : "Reset links work once and expire after an hour. Request a new one to choose your password."}
        </p>
        <ButtonLink size="lg" href={forgotHref}>
          Request a new link
        </ButtonLink>
        <p className="kc-admin-signin__foot">
          <Link to="/sign-in">Back to sign in</Link>
        </p>
      </AuthCard>
    );

  if (state === "done")
    return (
      <AuthCard title={invite ? "Your password is set" : "Your password has been reset"}>
        <Banner variant="success">
          {invite
            ? "You can now sign in with your email and new password."
            : "You can now sign in with your new password. Other devices have been signed out."}
        </Banner>
        <ButtonLink size="lg" href={signInHref}>
          Go to sign in
        </ButtonLink>
      </AuthCard>
    );

  return (
    <AuthCard
      title={invite ? "Set your password" : "Choose a new password"}
      onSubmit={onSubmit}
      noValidate
    >
      {invite && (
        <p className="kc-admin-signin__lead">
          Welcome! Choose a password to finish setting up your account.
        </p>
      )}
      {error && <Banner variant="danger">{error}</Banner>}
      <TextField
        label={invite ? "Password" : "New password"}
        name="password"
        type="password"
        autoComplete="new-password"
        help={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        error={fieldError ?? undefined}
        required
      />
      <Button type="submit" size="lg" loading={busy}>
        {invite ? "Set password" : "Reset password"}
      </Button>
    </AuthCard>
  );
}
