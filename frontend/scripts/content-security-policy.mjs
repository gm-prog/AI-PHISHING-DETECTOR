/**
 * SENTINEL AI — Content Security Policy for a same-origin deployment.
 *
 * Why this exists
 * ---------------
 * The frontend talks to its own Vercel origin. `/api/*` is an external rewrite
 * to the Render backend, so from the browser's point of view the API *is* the
 * app origin. Before this module the deployment had no CSP at all, so a
 * successful script injection could exfiltrate session data to any origin.
 *
 * Because the API is same-origin, `connect-src` is exactly `'self'`. There is no
 * need for — and no way to express — the Render hostname here, which is the
 * point of the architecture: the upstream origin is never named in a policy that
 * ships to the browser.
 *
 * Design rules
 * ------------
 *   1. **No upstream origin in the policy.** The Render hostname must not appear
 *      in any browser asset. Anything that would put it here is a design error.
 *   2. **Exact origins, never patterns.** The only external origins permitted are
 *      the two Google Fonts hosts the UI actually loads from. Wildcards such as
 *      `https://*.onrender.com` are never emitted.
 *   3. **Fail closed.** Anything not named below is denied. No `*`, no bare
 *      `https:`, no `'unsafe-inline'`, no `'unsafe-eval'`, no `blob:`.
 *
 * The policy is delivered as an HTTP response header by `vercel.mjs`. It is not
 * injected as a `<meta>` tag: `frame-ancestors` is ignored in meta, and a header
 * also covers responses that are not HTML.
 */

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
 * Build the policy object. Directive names map to space-separated source lists.
 *
 * There is deliberately no parameter: the policy is a constant function of the
 * architecture, not of the environment. Nothing configured per-deployment —
 * least of all the backend origin — can reach it.
 *
 * @returns {Record<string, string[]>}
 */
export function buildCspDirectives() {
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
    //
    // No `style-src-attr` relaxation is declared. React/Framer Motion JSX
    // `style` props are applied through the CSSOM, not through a `style`
    // attribute, and CSP does not govern CSSOM writes. See docs/deployment.md.
    "style-src": ["'self'", FONT_STYLESHEET_ORIGIN],

    // Self-hosted fonts plus the gstatic files Google Fonts CSS points at.
    "font-src": ["'self'", FONT_FILE_ORIGIN],

    // `data:` is required because GlassSurface assigns an SVG data URL to an
    // <feImage href> (src/components/GlassSurface.jsx). The Markdown export uses
    // a Blob URL only as an <a download> target, which is a navigation rather
    // than a fetch, so `blob:` is not needed.
    "img-src": ["'self'", "data:"],

    // Same-origin by construction: `/api/*` is proxied by this same origin, so
    // the backend host never appears here.
    "connect-src": ["'self'"],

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

/** Full pipeline: directive object in, header value out. */
export function buildContentSecurityPolicy() {
  return { policy: serializeCsp(buildCspDirectives()) };
}
