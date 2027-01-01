import { createMiddleware } from "hono/factory";
import { HttpError } from "./errors.js";

/** Guards the giving routes: 404 unless donations are switched on (DONATIONS_ENABLED). */
export const requireDonationsEnabled = (enabled: boolean) =>
  createMiddleware(async (_c, next) => {
    if (!enabled) throw new HttpError(404, "not_found", "online giving is not available");
    await next();
  });
