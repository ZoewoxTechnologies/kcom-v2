import type { BetterAuthPlugin } from "better-auth";
import { isAPIError } from "better-auth/api";
import { haveIBeenPwned } from "better-auth/plugins";

/** Error code the API returns when a new password is in a known breach. */
export const PASSWORD_COMPROMISED = "PASSWORD_COMPROMISED";

/**
 * Rejects new passwords found in the Have I Been Pwned corpus on reset (and
 * invite set-password) and change-password. Only the first 5 characters of the
 * password's SHA-1 hash leave the server (k-anonymity).
 *
 * Fails open: when HIBP cannot be reached or answers badly, the password is
 * accepted and a warning is logged, so an outage never blocks a reset.
 */
export function passwordBreachCheck(): BetterAuthPlugin {
  const plugin = haveIBeenPwned({
    paths: ["/reset-password", "/change-password"],
    customPasswordCompromisedMessage:
      "This password has appeared in a data breach. Choose another.",
  });
  return {
    ...plugin,
    init(ctx) {
      const unchecked = ctx.password.hash;
      const { password } = plugin.init(ctx).context;
      return {
        context: {
          password: {
            ...password,
            async hash(value: string) {
              try {
                return await password.hash(value);
              } catch (err) {
                if (isAPIError(err) && err.body?.code === PASSWORD_COMPROMISED) throw err;
                console.warn("password breach check skipped: HIBP unreachable", err);
                return unchecked(value);
              }
            },
          },
        },
      };
    },
  };
}
