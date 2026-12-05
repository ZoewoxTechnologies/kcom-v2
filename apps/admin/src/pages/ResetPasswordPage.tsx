import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useHref, useSearchParams } from "react-router";
import { Banner, Button, ButtonLink, TextField } from "@kcom/ui";
import { resetPassword } from "../auth/api";
import { AuthCard } from "./AuthCard";

/** Match the API's limits. */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

const tooShort = "That password is too short.";
const tooLong = `That password is too long. Use at most ${MAX_PASSWORD_LENGTH} characters.`;
const breached = "This password has appeared in a data breach. Choose another.";

const messages = {
  "rate-limited": "Too many attempts. Please wait a few minutes and try again.",
  error: "We couldn’t reach the server. Please try again.",
} as const;

/**
 * Where reset and invite links land. The API adds `token`, or `error` when the
 * link has expired or was used; invite links also carry `invite=1`.
 */
export function ResetPasswordPage() {
  const [params, setParams] = useSearchParams();
  // Read once: the token is then taken out of the address bar and history.
  const [token] = useState(() => (params.get("error") ? null : params.get("token")));
  const [invite] = useState(() => params.get("invite") === "1");
  useEffect(() => {
    if (params.has("token") || params.has("error"))
      setParams(invite ? { invite: "1" } : {}, { replace: true });
  }, [params, setParams, invite]);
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
    if (password.length > MAX_PASSWORD_LENGTH) {
      setFieldError(tooLong);
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await resetPassword(token!, password);
    setBusy(false);
    if (result.ok) setState("done");
    else if (result.reason === "invalid-token") setState("invalid");
    else if (result.reason === "too-short") setFieldError(tooShort);
    else if (result.reason === "too-long") setFieldError(tooLong);
    else if (result.reason === "breached") setFieldError(breached);
    else setError(messages[result.reason]);
  }

  if (state === "invalid")
    return (
      <AuthCard title="This link has expired">
        <p className="kc-admin-signin__lead">
          {invite
            ? "Invite links can be used once and are valid for one hour. Request a new link below, or ask an admin to resend your invite."
            : "Reset links can be used once and are valid for one hour. Request a new one to choose your password."}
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
