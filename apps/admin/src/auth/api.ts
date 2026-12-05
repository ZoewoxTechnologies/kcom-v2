import type { UserRole } from "@kcom/permissions";
import { ApiError, apiBaseUrl, apiFetch, apiJson } from "../api/client";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  /** Profile photo URL; null or absent shows initials. */
  image?: string | null;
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

/** Renames the signed-in user. Throws when the API refuses. */
export async function updateName(name: string): Promise<void> {
  const res = await call("/update-user", { method: "POST", body: JSON.stringify({ name }) });
  if (!res.ok) throw new Error("update failed");
}

/** Changes the password; true on success. Callers show one generic message on failure. */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
  revokeOtherSessions: boolean;
}): Promise<boolean> {
  try {
    const res = await call("/change-password", { method: "POST", body: JSON.stringify(input) });
    return res.ok;
  } catch {
    return false;
  }
}

export interface DeviceSession {
  id: string;
  userAgent: string | null;
  updatedAt: string;
}

/** Every unexpired session of the signed-in user. */
export async function listSessions(): Promise<DeviceSession[]> {
  const res = await call("/list-sessions");
  if (!res.ok) throw new Error("list sessions failed");
  return (await res.json()) as DeviceSession[];
}

/** Id of this browser's session, used to mark "This device". */
export async function currentSessionId(): Promise<string | null> {
  const res = await call("/get-session");
  if (!res.ok) throw new Error("session request failed");
  const body = (await res.json()) as { session?: { id?: string } } | null;
  return body?.session?.id ?? null;
}

/** Signs out every session except this one. */
export async function revokeOtherSessions(): Promise<void> {
  const res = await call("/revoke-other-sessions", { method: "POST", body: "{}" });
  if (!res.ok) throw new Error("revoke failed");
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

/** Uploads the signed-in user's profile photo; resolves to the new photo URL. */
export async function uploadProfilePhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  // Not apiFetch: the browser must set the multipart content type and boundary.
  const res = await fetch(`${apiBaseUrl()}/admin/profile/photo`, {
    method: "PUT",
    credentials: "include",
    body: form,
  });
  const body = (await res.json().catch(() => null)) as {
    image?: string;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok || !body?.image) {
    throw new ApiError(body?.error?.message ?? "upload failed", res.status, body?.error?.code);
  }
  return body.image;
}

/** Removes the signed-in user's profile photo, so initials show again. */
export async function removeProfilePhoto(): Promise<void> {
  await apiJson<void>("/admin/profile/photo", { method: "DELETE" });
}
