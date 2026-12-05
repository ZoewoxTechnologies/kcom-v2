import type { UserRole } from "@kcom/permissions";
import { apiFetch } from "../api/client";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

const call = (path: string, init?: RequestInit) => apiFetch(`/api/auth${path}`, init);

/** The signed-in user, or null when there is no valid session. */
export async function getSession(): Promise<SessionUser | null> {
  const res = await call("/get-session");
  if (!res.ok) throw new Error("session request failed");
  const body = (await res.json()) as { user?: SessionUser } | null;
  return body?.user ?? null;
}

export type SignInResult =
  { ok: true } | { ok: false; reason: "invalid" | "rate-limited" | "error" };

export async function signIn(email: string, password: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await call("/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { ok: false, reason: "error" };
  }
  if (res.ok) return { ok: true };
  if (res.status === 429) return { ok: false, reason: "rate-limited" };
  return { ok: false, reason: res.status >= 500 ? "error" : "invalid" };
}

export async function signOut(): Promise<void> {
  await call("/sign-out", { method: "POST", body: "{}" });
}

export type RequestResetResult = { ok: true } | { ok: false; reason: "rate-limited" | "error" };

/** Emails a reset link that opens `redirectTo`. Succeeds whether or not the email has an account. */
export async function requestPasswordReset(
  email: string,
  redirectTo: string,
): Promise<RequestResetResult> {
  let res: Response;
  try {
    res = await call("/request-password-reset", {
      method: "POST",
      body: JSON.stringify({ email, redirectTo }),
    });
  } catch {
    return { ok: false, reason: "error" };
  }
  if (res.ok) return { ok: true };
  return { ok: false, reason: res.status === 429 ? "rate-limited" : "error" };
}

export type ResetPasswordResult =
  | { ok: true }
  | {
      ok: false;
      reason: "invalid-token" | "too-short" | "too-long" | "breached" | "rate-limited" | "error";
    };

/** Sets a new password with the token from a reset or invite link. */
export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<ResetPasswordResult> {
  let res: Response;
  try {
    res = await call("/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    });
  } catch {
    return { ok: false, reason: "error" };
  }
  if (res.ok) return { ok: true };
  if (res.status === 429) return { ok: false, reason: "rate-limited" };
  const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
  const code = body?.error?.code;
  if (code === "invalid_token") return { ok: false, reason: "invalid-token" };
  if (code === "password_too_short") return { ok: false, reason: "too-short" };
  if (code === "password_too_long") return { ok: false, reason: "too-long" };
  if (code === "password_compromised") return { ok: false, reason: "breached" };
  return { ok: false, reason: "error" };
}
