/**
 * SENTINEL AI — Vercel project configuration (programmatic).
 *
 * Why `vercel.mjs` instead of `vercel.json`
 * -----------------------------------------
 * Two things are needed that a static JSON file cannot express:
 *
 *   1. The Content-Security-Policy is computed in code (see
 *      `scripts/content-security-policy.mjs`), so the header value is not a
 *      literal.
 *   2. The `/api/*` external rewrite must carry a **request-header transform**
 *      that injects the proxy secret from a server-side deployment variable.
 *      That is only expressible through `routes[].transforms`, which the
 *      `@vercel/config` helpers generate, and `routes` cannot be mixed with a
 *      plain `rewrites` array.
 *
 * Vercel accepts exactly one configuration file, so this replaces
 * `vercel.json` in full. Everything the old file described is preserved: build
 * command, Vite framework preset, `dist` output directory, the SPA catch-all,
 * and the five security headers.
 *
 * Secret handling
 * ---------------
 * `deploymentEnv("SENTINEL_PROXY_SHARED_SECRET")` emits the literal placeholder
 * `$SENTINEL_PROXY_SHARED_SECRET`, which Vercel resolves **at request time** from
 * the deployment's server-side environment. The secret is therefore:
 *   * never present in this file's emitted JSON;
 *   * never in the client bundle (it is not a `VITE_*` variable);
 *   * never logged by this module.
 *
 * The upstream origin is likewise server-side: `SENTINEL_API_ORIGIN` is read here
 * once, at configuration build time, and appears only as the rewrite `dest`.
 * That destination is consumed by Vercel's routing layer, not shipped to the
 * browser.
 *
 * Failure behaviour
 * -----------------
 * Importing this module runs validation. If either required variable is missing
 * or invalid, the import throws and the deployment build stops. There is no
 * fallback origin: a proxy that silently forwards to the wrong place is worse
 * than a failed build.
 *
 * Note: this file only *describes* configuration. Changing it does not modify
 * Project Settings, environment variables, domains, or any deployed project.
 */

import { createRoutes, deploymentEnv } from "@vercel/config/v1";

import { buildContentSecurityPolicy } from "./scripts/content-security-policy.mjs";
import {
  validateApiUpstreamOrigin,
  validateProxySecret,
} from "./scripts/api-upstream-origin.mjs";

/** Header the backend verifies to prove a request arrived through this proxy. */
export const PROXY_AUTH_HEADER = "x-sentinel-proxy-auth";

/** Server-side variable holding the proxy shared secret. */
export const PROXY_SECRET_ENV = "SENTINEL_PROXY_SHARED_SECRET";

/** Server-side variable holding the backend origin. */
export const API_ORIGIN_ENV = "SENTINEL_API_ORIGIN";

/**
 * Build contract carried over verbatim from the superseded `vercel.json`.
 *
 * These three properties are top-level `VercelConfig` fields (confirmed against
 * `@vercel/config@0.16.0` types: `buildCommand?: string | null`,
 * `outputDirectory?: string | null`, `framework?: Framework`). They are stated
 * explicitly rather than relying on project settings, because replacing
 * `vercel.json` with `vercel.mjs` must not silently hand build control back to
 * the dashboard: if the project's Build Command or Output Directory ever
 * diverges, the deployment would fail in a way that is hard to diagnose.
 */
export const BUILD_CONTRACT = Object.freeze({
  buildCommand: "npm run build",
  outputDirectory: "dist",
  framework: "vite",
});

/**
 * Headers that were already present in `vercel.json`, unchanged.
 *
 * They are applied to `/(.*)` exactly as before. `/api/*` responses additionally
 * receive the no-store headers below, because they are user-specific.
 */
const EXISTING_SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

/**
 * Cache directives applied to every `/api/*` response.
 *
 * Vercel honours `cache-control` from external origins by default for projects
 * created on or after 2026-04-06, so an API response *can* be stored on the CDN
 * unless told otherwise. Authenticated, per-user JSON must never be shared
 * between visitors, so three headers are set (Vercel's own CDN directive takes
 * precedence over the origin's, and the rewrite is also opted out below).
 */
const API_NO_STORE_HEADERS = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "CDN-Cache-Control", value: "no-store" },
  { key: "Vercel-CDN-Cache-Control", value: "no-store" },
  // Opt this rewrite out of Vercel's 2026 default of honouring upstream caching.
  { key: "x-vercel-enable-rewrite-caching", value: "0" },
];

/**
 * SPA fallback pattern.
 *
 * Anchored, and excluding `/api` and `/api/...`, so an unmatched API path can
 * never be answered with the HTML shell.
 */
export const SPA_FALLBACK_SRC = "^((?!\\/api(?:\\/|$)).*)$";

/**
 * Build the complete Vercel configuration.
 *
 * Exported for tests: they assert ordering, transform shape, secret handling and
 * header presence without needing a deployment.
 *
 * @param {Record<string, string | undefined>} env
 */
export function buildVercelConfig(env = {}) {
  const originOutcome = validateApiUpstreamOrigin(env[API_ORIGIN_ENV]);
  if (!originOutcome.ok) {
    throw new Error(`Refusing to build Vercel configuration: ${originOutcome.message}`);
  }

  const secretOutcome = validateProxySecret(env[PROXY_SECRET_ENV]);
  if (!secretOutcome.ok) {
    throw new Error(`Refusing to build Vercel configuration: ${secretOutcome.message}`);
  }

  const { policy } = buildContentSecurityPolicy();
  const router = createRoutes();

  // -------------------------------------------------------------------------
  // Route table — order is the priority mechanism, and each rule's
  // continuation behaviour is load-bearing:
  //
  //   * In `routes`, the FIRST matching entry ends routing unless it sets
  //     `continue: true` (Vercel docs: "you use `continue: true` to prevent
  //     stopping at the first match"). The previous layout registered the API
  //     rewrite first, so it terminated routing before the header rules could
  //     run, and the SPA fallback terminated `/` before its security headers
  //     were ever reached.
  //   * Response-header rules must therefore CONTINUE, otherwise they stop a
  //     request at the header rule and the page is never served.
  //   * The rewrite and the SPA fallback must NOT continue: each is terminal.
  //
  // Declared order (and why):
  //   1. Security headers + CSP, all paths, `continue: true`.
  //   2. API no-store headers, /api/*, `continue: true`. Registered after (1) so
  //      these win for API responses; no key overlaps with (1).
  //   3. `handle: "filesystem"` — serve real files (built JS/CSS, favicon)
  //      before any fallback. Without it, the SPA fallback would rewrite
  //      `/assets/index-abc123.js` to `index.html` and the app would not boot.
  //   4. API proxy rewrite (terminal). Reached only for paths with no static
  //      file, so `/api`, `/api/health`, `/api/unknown` all reach the backend
  //      and an unknown API path returns the backend's error, never the shell.
  //   5. SPA fallback (terminal), excluding /api.
  // -------------------------------------------------------------------------

  // 1. Security headers, including the CSP. `continue: true` is essential: this
  //    rule must decorate the response without terminating routing.
  registerResponseHeaders(
    router,
    "/(.*)",
    [{ key: "Content-Security-Policy", value: policy }, ...EXISTING_SECURITY_HEADERS],
    { continue: true },
  );

  // 2. API no-store contract. Also continues, so the request still reaches the
  //    proxy rewrite below. These are response-header transforms, so they apply
  //    to the rewritten response as well as to backend error responses.
  registerResponseHeaders(router, "/api/(.*)", API_NO_STORE_HEADERS, { continue: true });

  // 4. API proxy. Terminal. `respectOriginCacheControl: false` is the
  //    programmatic equivalent of the `x-vercel-enable-rewrite-caching: 0`
  //    header above; both are set.
  router.route(
    router.rewrite("/api/:path*", `${originOutcome.origin}/api/:path*`, {
      requestHeaders: {
        // `set` overwrites any client-supplied copy of this header, so a browser
        // cannot forge proxy identity. `deploymentEnv` returns the opaque `$NAME`
        // placeholder resolved by Vercel at request time.
        [PROXY_AUTH_HEADER]: deploymentEnv(PROXY_SECRET_ENV),
      },
      respectOriginCacheControl: false,
    }),
  );

  // 5. SPA fallback, excluding /api so an unmatched API path returns the
  //    backend's error rather than the HTML shell.
  //
  //    The source is a fully anchored regex on purpose. A bare lookahead such as
  //    `/((?!api/).*)` compiles to an *unanchored* pattern, so it also matches the
  //    suffix of `/api/health` (the `health` segment) and would serve the HTML
  //    shell for exactly the requests this rule must not capture. Anchoring with
  //    `^`/`$` and using `(?!api(?:/|$))` keeps `/api` and `/api/...` out while
  //    still matching every app route, including the bare `/`.
  //    The library requires lookaheads to be wrapped in a group, hence
  //    `((?!...).*)` rather than a bare `(?!...)`, and the whole thing is
  //    anchored with `^...$`. It is registered as an explicit `src` route rather
  //    than through `rewrite()`, because without transforms `rewrite()` emits a
  //    path-to-regexp `source` (which Vercel compiles with its own anchoring and
  //    which did not reproduce these semantics when checked).
  router.route({
    src: SPA_FALLBACK_SRC,
    dest: "/index.html",
  });

  // 3. Filesystem handling. `Router#route()` refuses a bare `{handle}` entry
  //    ("Route must define either `src` or `source`") and `getConfig()` offers
  //    no way to add one, so it is placed into the emitted table at the exact
  //    position it must occupy: after the header rules, before the rewrite.
  return withFilesystemHandle({ ...BUILD_CONTRACT, ...router.getConfig() });
}

/**
 * Insert the filesystem routing phase into an emitted `routes` table.
 *
 * Position: immediately after the leading `continue: true` header rules and
 * before the first terminal rewrite/fallback. That is what lets a built asset
 * resolve to itself while an unmatched app route still falls through to
 * `index.html`.
 *
 * @param {Record<string, unknown> & { routes?: Array<Record<string, unknown>> }} config
 */
function withFilesystemHandle(config) {
  const routes = Array.isArray(config.routes) ? [...config.routes] : [];
  if (routes.some((route) => route && route.handle === "filesystem")) {
    throw new Error("Refusing to build Vercel configuration: duplicate filesystem handle.");
  }
  const firstTerminal = routes.findIndex((route) => typeof route.dest === "string");
  const insertAt = firstTerminal === -1 ? routes.length : firstTerminal;
  routes.splice(insertAt, 0, { handle: "filesystem" });
  return { ...config, routes };
}

/**
 * Register response headers as a `routes`-format rule.
 *
 * Why this helper exists: in `@vercel/config@0.16.0`, `Router#header()` is only a
 * *builder* — it validates and returns a `HeaderRule`, but never appends to the
 * internal `headerRules` array, so `getConfig()` drops it. `getConfig()` also
 * refuses to mix `headers` with `routes`, and the API rewrite needs `routes`
 * because it carries transforms. The library's own conversion turns a header rule
 * into `{ src, transforms: [{ type: 'response.headers', op: 'set', ... }] }`, so
 * this helper reproduces exactly that mapping and registers it via `route()`.
 *
 * @param {import("@vercel/config/v1").Router} router
 * @param {string} source
 * @param {{ key: string, value: string }[]} headers
 * @param {{ continue?: boolean }} [options]
 */
function registerResponseHeaders(router, source, headers, options = {}) {
  router.route({
    src: toRouteRegex(source),
    transforms: headers.map((header) => ({
      type: "response.headers",
      op: "set",
      target: { key: header.key },
      args: header.value,
    })),
    // Header rules must not terminate routing, or the request would stop here
    // and the page/rewrite would never be reached.
    ...(options.continue ? { continue: true } : {}),
  });
}

/**
 * Convert a path-to-regexp source pattern into the regex form `routes` expects.
 *
 * `header()` validates the pattern but does not compile it, and a `routes` entry
 * is matched as a regular expression, so `/(.*)` must become `^/(.*)$`. Only the
 * two literal patterns used above are supported, deliberately: this is not a
 * general-purpose compiler and silently mishandling a pattern would be worse than
 * throwing.
 *
 * @param {string} source
 */
function toRouteRegex(source) {
  if (source === "/(.*)") return "^/(.*)$";
  if (source === "/api/(.*)") return "^\\/api(?:\\/(.*))?$";
  throw new Error(`Unsupported header source pattern: ${source}`);
}

/**
 * @type {import("@vercel/config/v1").VercelConfig}
 */
export const config = buildVercelConfig(process.env);

export default config;
