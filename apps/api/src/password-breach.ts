import type { BetterAuthPlugin } from "better-auth";
import { isAPIError } from "better-auth/api";
import { haveIBeenPwned } from "better-auth/plugins";

/** Error code the API returns when a new password is in a known breach. */
export const PASSWORD_COMPROMISED = "PASSWORD_COMPROMISED";

/** How long to wait for HIBP before accepting the password unchecked. */
export const BREACH_CHECK_TIMEOUT_MS = 4000;

export type BreachCheckOptions = { timeoutMs?: number };

type Hash = (password: string) => Promise<string>;

const isCompromised = (err: unknown) => isAPIError(err) && err.body?.code === PASSWORD_COMPROMISED;

/**
 * Runs `check` (the breach check), then `hash`. A compromised password is
 * rejected. Any other check failure, or no answer within `timeoutMs`, is
 * logged and the password is accepted (fail open). Errors from `hash` itself
 * always propagate.
 */
export function checkThenHash(check: Hash, hash: Hash, timeoutMs: number): Hash {
  return async (password) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${timeoutMs} ms`)), timeoutMs);
    });
    try {
      await Promise.race([check(password), timeout]);
    } catch (err) {
      if (isCompromised(err)) throw err;
      console.warn("password breach check skipped: HIBP unreachable", err);
    } finally {
      clearTimeout(timer);
    }
    return hash(password);
  };
}

/**
 * Rejects new passwords found in the Have I Been Pwned corpus on reset (and
 * invite set-password) and change-password. Only the first 5 characters of the
 * password's SHA-1 hash leave the server (k-anonymity).
 *
 * Fails open: when HIBP cannot be reached, answers badly or takes longer than
 * the timeout, the password is accepted and a warning is logged, so an outage
 * never blocks a reset.
 */
export function passwordBreachCheck({
  timeoutMs = BREACH_CHECK_TIMEOUT_MS,
}: BreachCheckOptions = {}): BetterAuthPlugin {
  const plugin = haveIBeenPwned({
    paths: ["/reset-password", "/change-password"],
    customPasswordCompromisedMessage:
      "This password has appeared in a data breach. Choose another.",
  });
  return {
    ...plugin,
    init(ctx) {
      const hash = ctx.password.hash;
      // The stock plugin checks the path, calls HIBP, then hashes. Give it a no-op
      // hash so it only checks; the real hash runs outside the fail-open handling.
      const { password } = plugin.init({
        ...ctx,
        password: { ...ctx.password, hash: async () => "" },
      }).context;
      return {
        context: {
          password: { ...password, hash: checkThenHash(password.hash, hash, timeoutMs) },
        },
      };
    },
  };
}
