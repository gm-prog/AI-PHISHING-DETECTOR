/**
 * CSRF header construction for the browser client.
 *
 * The backend implements double-submit CSRF protection: a state-changing request
 * is accepted only when the `X-CSRF-Token` header equals the readable
 * `sentinel_csrf` cookie (backend/app/main.py, csrf_protection middleware).
 *
 * The token therefore has to be read from `document.cookie` and echoed back as a
 * header on every unsafe request. That echo is what this module builds.
 *
 * Why this works here and did not before
 * --------------------------------------
 * The previous deployment called the Render backend directly, so the browser
 * stored `sentinel_csrf` against `<service>.onrender.com`. `document.cookie`
 * returns cookies for *this document's origin* only, so the token was
 * structurally invisible and every unsafe request failed with 403.
 *
 * Under the same-origin proxy every request goes to `/api/*` on the app's own
 * origin, and the backend's `Set-Cookie` arrives on that same origin (host-only,
 * no `Domain` attribute). `document.cookie` therefore sees `sentinel_csrf`, and
 * this module works exactly as designed.
 *
 * Why this is a separate module
 * -----------------------------
 * These helpers used to live inside `AuthContext.tsx`, which is a `.tsx` React
 * component that `node --test` cannot import. Keeping the logic here — with the
 * cookie reader injectable — makes header construction directly testable without
 * adding a DOM test framework or any new dependency.
 *
 * Using `Headers` correctly matters. A `Headers` instance stores its entries
 * internally, so it has no enumerable own properties:
 *
 *     { ...new Headers({ "X-CSRF-Token": "t" }) }   // -> {}   (token lost)
 *
 * Spreading a `Headers` object into a plain object therefore silently drops
 * every header. Always pass the `Headers` instance to `fetch` as-is, or build on
 * top of it with `new Headers(...)`. Never spread it.
 */

/** Cookie name set by the backend for double-submit verification. */
export const CSRF_COOKIE_NAME = "sentinel_csrf";

/** Header the backend compares against the cookie. */
export const CSRF_HEADER_NAME = "X-CSRF-Token";

/**
 * Every API path the browser is allowed to use, relative to its own origin.
 *
 * The browser must never be given an absolute backend URL: the Render hostname
 * is a server-side deployment detail, held only in Vercel's configuration.
 */
export const API_PATHS = Object.freeze({
  health: "/api/health",
  ready: "/api/ready",
  me: "/api/auth/me",
  login: "/api/auth/login",
  register: "/api/auth/register",
  logout: "/api/auth/logout",
  analyze: "/api/analyze",
  history: "/api/history",
  historyItem: (id) => `/api/history/${encodeURIComponent(id)}`,
});

/**
 * Methods the backend exempts from CSRF verification
 * (`request.method not in {"GET", "HEAD", "OPTIONS"}` in app/main.py).
 */
const CSRF_EXEMPT_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * @typedef {(name: string) => string | null} CookieReader
 */

/**
 * Default reader: the current document's cookies.
 *
 * @type {CookieReader}
 */
export function readDocumentCookie(name) {
  const prefix = `${name}=`;
  // `document.cookie` is serialised by the user agent with "; " separators.
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(prefix));

  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

/**
 * Read a single cookie value.
 *
 * @param {string} name
 * @param {CookieReader} [readCookie]
 * @returns {string | null} `null` when the cookie is not readable.
 */
export function getCookie(name, readCookie = readDocumentCookie) {
  return readCookie(name);
}

/**
 * Build the headers for a request, adding `X-CSRF-Token` when required.
 *
 * Returns a `Headers` instance that can be handed straight to `fetch`. Caller
 * headers are preserved by copying them into the new instance rather than by
 * spreading.
 *
 * A missing or unreadable cookie yields no header. No token is ever fabricated:
 * sending a made-up value would fail the backend comparison anyway, and would
 * hide the real problem.
 *
 * @param {RequestInit} [options]
 * @param {CookieReader} [readCookie]
 * @returns {Headers}
 */
export function buildCsrfHeaders(options = {}, readCookie = readDocumentCookie) {
  const headers = new Headers(options.headers || {});
  const method = String(options.method || "GET").toUpperCase();

  if (!CSRF_EXEMPT_METHODS.has(method)) {
    const token = getCookie(CSRF_COOKIE_NAME, readCookie);
    if (token) {
      headers.set(CSRF_HEADER_NAME, token);
    }
  }

  return headers;
}

/**
 * Build a complete `RequestInit` for a same-origin JSON request.
 *
 * `credentials: "include"` is preserved: the session cookie is host-only on this
 * origin, and including it is what carries the session.
 *
 * @param {{ method?: string, body?: unknown, headers?: HeadersInit }} [options]
 * @param {CookieReader} [readCookie]
 * @returns {RequestInit}
 */
export function buildSameOriginRequestInit(options = {}, readCookie = readDocumentCookie) {
  const method = String(options.method || "GET").toUpperCase();
  const init = {
    method,
    headers: buildCsrfHeaders(
      { method, headers: options.headers },
      readCookie,
    ),
    credentials: "include",
  };

  if (options.body !== undefined) {
    init.headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(options.body);
  }

  return init;
}

/**
 * Build the complete `RequestInit` for the JSON auth endpoints
 * (`/api/auth/login` and `/api/auth/register`).
 *
 * Both endpoints have identical transport requirements, so building the init in
 * one place keeps `Content-Type` and `X-CSRF-Token` together and prevents the two
 * call sites from drifting apart.
 *
 * @param {{ email: string, password: string }} credentials
 * @param {CookieReader} [readCookie]
 * @returns {RequestInit}
 */
export function buildAuthRequestInit(credentials, readCookie = readDocumentCookie) {
  return buildSameOriginRequestInit(
    { method: "POST", body: credentials },
    readCookie,
  );
}
