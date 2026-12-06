/**
 * Optional name for a new subscriber, set from the confirmed page.
 *
 * The API's confirm redirect adds a short-lived signed token (`?t=`) that says who the
 * subscriber is, so no email is ever in a URL. POST {api}/subscribers/name { token, name }
 * answers 204; 400 is a bad name or an expired token, 429 means rate limited.
 */

export const NAME_MAX = 100;

export const NAME_REQUIRED = "Please enter your name.";
export const NAME_TOO_LONG = `Please keep your name under ${NAME_MAX + 1} characters.`;
export const NAME_EXPIRED = "Sorry, this page has timed out. Your subscription is still active.";
export const NAME_RATE_LIMITED = "Too many attempts just now. Please try again in a little while.";
export const NAME_FAILED = "Sorry, we could not save your name. Please try again in a moment.";

export function validateName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return NAME_REQUIRED;
  if (name.length > NAME_MAX) return NAME_TOO_LONG;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return NAME_REQUIRED;
  return null;
}

export type NameResult =
  { ok: true; name: string } | { ok: false; message: string; status: 400 | 429 | 502 };

/** POST the name to the API. Only a 2xx response is `ok`; everything else, including network errors, is a failure. */
export async function submitName(
  apiUrl: string | undefined,
  input: { token: string; name: string; clientIp?: string },
  fetcher: typeof fetch = fetch,
): Promise<NameResult> {
  const fail = (message = NAME_FAILED, status: 400 | 429 | 502 = 502): NameResult => ({
    ok: false,
    message,
    status,
  });
  const invalid = validateName(input.name);
  if (invalid) return fail(invalid, 400);
  if (!apiUrl || !input.token) return fail(input.token ? NAME_FAILED : NAME_EXPIRED);
  const name = input.name.trim();
  try {
    const res = await fetcher(`${apiUrl.replace(/\/+$/, "")}/subscribers/name`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(input.clientIp ? { "x-forwarded-for": input.clientIp } : {}),
      },
      body: JSON.stringify({ token: input.token, name }),
    });
    if (res.ok) return { ok: true, name };
    if (res.status === 400) return fail(NAME_EXPIRED, 400);
    if (res.status === 429) return fail(NAME_RATE_LIMITED, 429);
    return fail();
  } catch {
    return fail();
  }
}
