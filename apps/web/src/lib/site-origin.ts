import { siteOrigin } from "./seo";

const configured = () => import.meta.env.PUBLIC_SITE_URL ?? process.env.PUBLIC_SITE_URL;

/** The site's public origin for a request; throws in production when PUBLIC_SITE_URL is unset. */
export const publicOrigin = (url: URL): string =>
  siteOrigin(configured(), url.origin, import.meta.env.PROD);

/** A page's address for links people pass on: the public origin plus its path, never the request's address. */
export const publicUrl = (path: string, requestUrl: URL): string =>
  new URL(path, publicOrigin(requestUrl)).href;

/** Fails the server at start-up (rather than on the first page) when production has no PUBLIC_SITE_URL. */
export function assertSiteUrl(): void {
  if (import.meta.env.PROD) siteOrigin(configured(), "", true);
}
