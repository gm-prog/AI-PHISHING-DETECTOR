/**
 * SENTINEL AI — Content Security Policy derived from the validated API origin.
 *
 * Why this exists
 * ---------------
 * The frontend talks to exactly one backend, named at build time by
 * `VITE_API_BASE_URL`. Before this module the deployment had no CSP at all, so a
 * successful script injection could exfiltrate session data to any origin. The
 * policy computed here closes that gap *without* inventing an allowance for the
 * backend: the `connect-src` entry is the origin produced by the same validator
 * that gates the Vite build (`validate-api-base-url.mjs`).
 *
 * Design rules
 * ------------
 *   1. **Fail closed.** If the origin is missing, malformed, insecure, a
 *      placeholder, loopback, or otherwise rejected in deployment mode, this
 *      module throws. There is no "allow everything" fallback, because a CSP that
 *      degrades to `https:` on misconfiguration is worse than no CSP: it looks
 *      protective while permitting any host.
 *   2. **Exact origin, never a pattern.** The value comes from `URL.origin`, not
 *      from string surgery, so userinfo, paths, ports, queries and fragments
 *      cannot smuggle a different host into the directive. Wildcards such as
 *      `https://*.onrender.com` are never emitted.
 *   3. **Nothing broader than the audit.** Every external origin below is here
 *      because the application actually loads from it. See `docs/deployment.md`.
 *
 * The policy is delivered as an HTTP response header by `vercel.mjs`. It is not
 * injected as a `<meta>` tag: `frame-ancestors` is ignored in meta, and a header
 * also covers responses that are not HTML.
 */

import {
  LEVEL_ERROR,
  validateApiBaseUrl,
} from "./validate-api-base-url.mjs";

/** Fonts are the only third-party resources the UI loads. */
export const FONT_STYLESHEET_ORIGIN = "https://fonts.googleapis.com";
export const FONT_FILE_ORIGIN = "https://fonts.gstatic.com";

/**
 * Exact external origins permitted anywhere in the policy. Kept as an explicit
 * list so tests can assert the policy never grows an unaccounted origin.
 */
export const ALLOWED_EXTERNAL_ORIGINS = Object.freeze([
  FONT_STYLESHEET_ORIGIN,
  FONT_FILE_ORIGIN,
]);

/** Directive order is stable so the header is deterministic and diffable. */
const DIRECTIVE_ORDER = Object.freeze([
  "default-src",
  "script-src",
  "script-src-attr",
  "script-src-elem",
  "style-src",
  "style-src-attr",
  "font-src",
  "img-src",
  "connect-src",
  "object-src",
  "base-uri",
  "form-action",
  "frame-ancestors",
  "manifest-src",
  "worker-src",
]);

/**
 * Turn the validated value into a canonical origin, or throw.
 *
 * `validateApiBaseUrl` already rejects userinfo, paths, queries, fragments and
 * non-HTTPS schemes in deployment mode. This function re-derives the origin from
 * the parsed URL rather than echoing the input, so the emitted directive cannot
 * contain anything the parser normalised away.
 *
 * @param {string | undefined | null} rawValue
 * @returns {string} e.g. `https://sentinel-api.backend-infra.net`
 */
export function resolveApiOrigin(rawValue) {
  const outcome = validateApiBaseUrl(rawValue, { deployment: true });

  if (outcome.level !== "ok") {
    // Errors and warnings are both fatal here. In deployment mode the validator
    // upgrades every real problem to `error`; a `warning` would still mean the
    // value is not a public origin, which is not something a CSP can express.
    throw new Error(
      `Refusing to build Content-Security-Policy: ${outcome.message}`,
    );
  }

  let parsed;
  try {
    parsed = new URL(String(rawValue).trim());
  } catch {
    throw new Error(
      "Refusing to build Content-Security-Policy: VITE_API_BASE_URL is not an absolute URL.",
    );
  }

  if (parsed.protocol !== "https:") {
    throw new Error(
      "Refusing to build Content-Security-Policy: VITE_API_BASE_URL must use https.",
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error(
      "Refusing to build Content-Security-Policy: VITE_API_BASE_URL must not contain credentials.",
    );
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(
      "Refusing to build Content-Security-Policy: VITE_API_BASE_URL must be a bare origin.",
    );
  }

  // `URL.origin` drops the default port and lowercases the host, so the directive
  // is canonical.
  return parsed.origin;
}

/**
 * Build the policy object. Directive names map to space-separated source lists.
 *
 * @param {string} apiOrigin Canonical origin from {@link resolveApiOrigin}.
 * @returns {Record<string, string[]>}
 */
export function buildCspDirectives(apiOrigin) {
  if (typeof apiOrigin !== "string" || !apiOrigin.startsWith("https://")) {
    throw new Error(
      "Refusing to build Content-Security-Policy: an https API origin is required.",
    );
  }

  return {
    // Anything not named below is denied. No `*`, no bare `https:`.
    "default-src": ["'self'"],

    // Vite emits a single external module script. There is no inline script and
    // no eval, so neither `'unsafe-inline'` nor `'unsafe-eval'` appears.
    "script-src": ["'self'"],
    // Belt and braces: event-handler attributes and `<script>` elements are
    // denied separately, so a future `script-src` edit cannot silently permit an
    // inline handler.
    "script-src-attr": ["'none'"],
    "script-src-elem": ["'self'"],

    // Google Fonts serves the stylesheet; the app has no other external CSS.
    "style-src": ["'self'", FONT_STYLESHEET_ORIGIN],
    // React and Framer Motion render inline `style` attributes (RiskGauge,
    // ThreatRadar, Toast, GlassSurface). Those are style *attributes*, not inline
    // `<style>` elements, so only the attribute directive is relaxed:
    //   * `style-src` keeps `'unsafe-inline'` out, so injected <style> blocks fail;
    //   * the nonce/hash requirement does not apply to attributes;
    //   * `script-src` is untouched by this allowance.
    // 'unsafe-hashes' is deliberately NOT used: it would re-enable inline handlers
    // matched by hash without a nonce.
    "style-src-attr": ["'unsafe-inline'"],

    // Self-hosted fonts plus the gstatic files Google Fonts CSS points at.
    "font-src": ["'self'", FONT_FILE_ORIGIN],

    // `data:` is required by GlassSurface, which builds an SVG displacement map as
    // a data URL (src/components/GlassSurface.jsx). `blob:` is required by the
    // Markdown export, which downloads a generated Blob (src/components/LlmReport.tsx).
    "img-src": ["'self'", "data:", "blob:"],

    // The only permitted network destination besides the app's own origin.
    "connect-src": ["'self'", apiOrigin],

    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    // Must be delivered as a header to have any effect.
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'"],
  };
}

/**
 * Serialise directives in a stable order.
 *
 * @param {Record<string, string[]>} directives
 * @returns {string}
 */
export function serializeCsp(directives) {
  const names = [
    ...DIRECTIVE_ORDER.filter((name) => name in directives),
    ...Object.keys(directives).filter((name) => !DIRECTIVE_ORDER.includes(name)),
  ];

  return names
    .map((name) => `${name} ${directives[name].join(" ")}`)
    .join("; ");
}

/**
 * Full pipeline: validated environment value in, header value out.
 *
 * @param {string | undefined | null} rawValue The `VITE_API_BASE_URL` value.
 * @returns {{ apiOrigin: string, policy: string }}
 */
export function buildContentSecurityPolicy(rawValue) {
  const apiOrigin = resolveApiOrigin(rawValue);
  const policy = serializeCsp(buildCspDirectives(apiOrigin));
  return { apiOrigin, policy };
}
