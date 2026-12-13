/**
 * Regression tests for the emitted Vercel route table.
 *
 * Why these tests exist
 * ---------------------
 * The previous configuration registered its rules in an order that *looked*
 * correct but was not: in Vercel's `routes` format the first match terminates
 * routing unless the rule sets `continue: true`, and `@vercel/config` silently
 * drops the implicit filesystem phase. The result was that `/` never received
 * its CSP, `/assets/*.js` was rewritten to `index.html`, and no API response
 * ever reached the no-store transform.
 *
 * Asserting that header transforms merely *exist* cannot catch any of that, so
 * these tests do not do that. They interpret the emitted table with the routing
 * semantics Vercel documents and assert the outcome for specific request paths:
 *
 *   * `routes` are evaluated top to bottom;
 *   * a matching entry stops routing unless it sets `continue: true`;
 *   * the first matching *terminal* entry wins;
 *   * a `{ handle: "filesystem" }` entry serves an existing static file and
 *     otherwise falls through to the next route.
 *
 * The simulator below is deliberately small and explicit rather than clever: it
 * encodes exactly the documented rules, so a future change to the real config
 * that breaks continuation fails here with a readable diff.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SENTINEL_API_ORIGIN = "https://api.sentinel-demo.example.org";
process.env.SENTINEL_PROXY_SHARED_SECRET = "A".repeat(48);

// Imported after the environment is set: `vercel.mjs` evaluates its own
// configuration at module scope and throws when the environment is invalid.
const { default: config } = await import("../vercel.mjs");

const API_ORIGIN = "https://api.sentinel-demo.example.org";
const PROXY_HEADER = "x-sentinel-proxy-auth";

/** Built artefacts that would exist after `npm run build`. */
const STATIC_FILES = new Set([
  "/index.html",
  "/assets/index-abc123.js",
  "/assets/index-abc123.css",
  "/favicon.ico",
]);

/**
 * Interpret the emitted `routes` table the way Vercel documents it.
 *
 * @param {string} path
 * @returns {{
 *   served: string | null,       // static file served, if any
 *   rewrite: string | null,      // terminal destination, if any
 *   responseHeaders: Record<string, string>,
 *   requestHeaders: Record<string, string>,
 *   outcome: string,             // human-readable terminal outcome
 * }}
 */
function simulate(path) {
  const result = {
    served: null,
    rewrite: null,
    responseHeaders: {},
    requestHeaders: {},
    outcome: "fallthrough",
  };

  for (const route of config.routes) {
    // The filesystem phase: serve a real file if one exists, else continue.
    if (route.handle === "filesystem") {
      if (STATIC_FILES.has(path)) {
        result.served = path;
        result.outcome = `static:${path}`;
        return result;
      }
      continue;
    }

    // `src` is a PCRE-style regex. Vercel treats `src` as case-insensitive when
    // the configuration uses only `routes` (no rewrites/redirects/headers).
    const match = new RegExp(route.src, "i").exec(path);
    if (!match) continue;

    for (const transform of route.transforms ?? []) {
      const bucket =
        transform.type === "response.headers"
          ? result.responseHeaders
          : result.requestHeaders;
      // `set` is an assignment, which is what makes the proxy-auth transform
      // overwrite a client-supplied copy of the header.
      bucket[transform.target.key] = transform.args;
    }

    if (route.dest) {
      result.rewrite = route.dest.replace(/\$(\d+)/g, (_, index) => match[index] ?? "");
      result.outcome = `rewrite:${result.rewrite}`;
      return result; // terminal
    }

    if (route.continue === true) continue;

    result.outcome = "stopped-without-serving";
    return result;
  }

  return result;
}

const NO_STORE_KEYS = ["Cache-Control", "CDN-Cache-Control", "Vercel-CDN-Cache-Control"];
const SECURITY_KEYS = [
  "Content-Security-Policy",
  "X-Content-Type-Options",
  "X-Frame-Options",
  "Referrer-Policy",
  "Permissions-Policy",
  "Strict-Transport-Security",
];

test("route table has exactly the intended order and continuation flags", () => {
  const shape = config.routes.map((route) =>
    route.handle ? `handle:${route.handle}` : `${route.src}|continue=${route.continue === true}`,
  );

  assert.deepEqual(shape, [
    `^/(.*)$|continue=true`, // 1 security headers
    `^\\/api(?:\\/(.*))?$|continue=true`, // 2 API no-store
    "handle:filesystem", // 3 serve built assets
    `^\\/api(?:\\/((?:[^\\/]+?)(?:\\/(?:[^\\/]+?))*))?$|continue=false`, // 4 API proxy
    `^((?!\\/api(?:\\/|$)).*)$|continue=false`, // 5 SPA fallback
  ]);
});

test("every response-header rule continues, so it cannot terminate routing", () => {
  const headerRules = config.routes.filter(
    (route) =>
      typeof route.dest !== "string" &&
      Array.isArray(route.transforms) &&
      route.transforms.every((t) => t.type === "response.headers"),
  );
  assert.ok(headerRules.length >= 2);
  for (const rule of headerRules) {
    assert.equal(
      rule.continue,
      true,
      `header rule ${rule.src} must continue or it stops the request before the page is served`,
    );
  }
});

test("terminal rules never continue, so nothing falls through to the SPA shell", () => {
  const terminal = config.routes.filter((route) => typeof route.dest === "string");
  assert.ok(terminal.length >= 2);
  for (const rule of terminal) {
    assert.notEqual(rule.continue, true, `${rule.src} must be terminal`);
  }
});

test("/ receives the CSP and is served index.html, not stopped at a header rule", () => {
  const result = simulate("/");
  assert.equal(result.outcome, "rewrite:/index.html");
  for (const key of SECURITY_KEYS) {
    assert.ok(result.responseHeaders[key], `/ must carry ${key}`);
  }
  // The no-store contract is for API responses only.
  for (const key of NO_STORE_KEYS) {
    assert.equal(result.responseHeaders[key], undefined, `/ must not carry ${key}`);
  }
});

test("/dashboard is served the SPA shell with security headers", () => {
  const result = simulate("/dashboard");
  assert.equal(result.outcome, "rewrite:/index.html");
  assert.ok(result.responseHeaders["Content-Security-Policy"]);
  assert.equal(result.responseHeaders["Cache-Control"], undefined);
});

test("/assets/example.js resolves to the built asset, not index.html", () => {
  const result = simulate("/assets/index-abc123.js");
  assert.equal(result.served, "/assets/index-abc123.js");
  assert.equal(result.rewrite, null, "a built asset must never be rewritten to the SPA shell");
  assert.ok(result.responseHeaders["Content-Security-Policy"]);
});

test("/api/health reaches the backend with proxy auth and no-store headers", () => {
  const result = simulate("/api/health");
  assert.equal(result.rewrite, `${API_ORIGIN}/api/health`);
  assert.equal(result.requestHeaders[PROXY_HEADER], "$SENTINEL_PROXY_SHARED_SECRET");
  for (const key of NO_STORE_KEYS) {
    assert.ok(result.responseHeaders[key], `/api/health must carry ${key}`);
  }
  assert.equal(result.responseHeaders["x-vercel-enable-rewrite-caching"], "0");
});

test("/api/auth/login reaches the backend with proxy auth and no-store headers", () => {
  const result = simulate("/api/auth/login");
  assert.equal(result.rewrite, `${API_ORIGIN}/api/auth/login`);
  assert.equal(result.requestHeaders[PROXY_HEADER], "$SENTINEL_PROXY_SHARED_SECRET");
  assert.equal(result.responseHeaders["Cache-Control"], "private, no-store");
});

test("/api/unknown reaches the backend rather than the SPA shell", () => {
  const result = simulate("/api/unknown");
  assert.equal(result.rewrite, `${API_ORIGIN}/api/unknown`);
  assert.notEqual(result.outcome, "rewrite:/index.html");
  assert.equal(result.responseHeaders["Cache-Control"], "private, no-store");
});

test("bare /api also reaches the backend", () => {
  const result = simulate("/api");
  assert.ok(result.rewrite && result.rewrite.startsWith(API_ORIGIN), "bare /api must proxy");
  assert.equal(result.responseHeaders["Cache-Control"], "private, no-store");
});

test("/apix is an app route, not an API path", () => {
  const result = simulate("/apix");
  assert.equal(result.outcome, "rewrite:/index.html");
});

test("proxy-auth transform uses `set` so a client-supplied value is overwritten", () => {
  const apiRoute = config.routes.find(
    (route) => typeof route.dest === "string" && route.dest.startsWith(API_ORIGIN),
  );
  assert.ok(apiRoute, "API rewrite must exist");
  const transform = apiRoute.transforms.find((t) => t.target?.key === PROXY_HEADER);
  assert.ok(transform, "proxy-auth transform must exist");
  assert.equal(transform.op, "set", "`set` overwrites; `append` would let a client forge identity");
  assert.equal(transform.type, "request.headers");
  assert.deepEqual(transform.env, ["SENTINEL_PROXY_SHARED_SECRET"]);
  assert.equal(transform.args, "$SENTINEL_PROXY_SHARED_SECRET");
});

test("the upstream origin is server-side only and never a literal in the table", () => {
  const serialised = JSON.stringify(config);
  assert.ok(!serialised.includes("SENTINEL_PROXY_SHARED_SECRET="), "secret value must not be serialised");
  assert.ok(!/[A-Za-z0-9_-]{48,}/.test(serialised.replace(/"A{48}"/g, "")), "no long literal secrets");
});

// ---------------------------------------------------------------------------
// Phase 1.2 Finding B — build contract preserved from the superseded vercel.json
// ---------------------------------------------------------------------------

test("build contract from the original vercel.json is preserved verbatim", () => {
  // The original `vercel.json` pinned all three explicitly. Replacing it with a
  // programmatic config must not silently hand build control back to the
  // dashboard's Project Settings, or a deployment could build the wrong command
  // or publish the wrong directory.
  assert.equal(config.buildCommand, "npm run build");
  assert.equal(config.outputDirectory, "dist");
  assert.equal(config.framework, "vite");
});

test("build contract is exported so it can be asserted without a deployment", async () => {
  const module = await import("../vercel.mjs");
  assert.deepEqual(
    { ...module.BUILD_CONTRACT },
    { buildCommand: "npm run build", outputDirectory: "dist", framework: "vite" },
  );
});

test("build contract survives alongside the route table", () => {
  // Guards against a future refactor returning `router.getConfig()` directly and
  // dropping the top-level properties.
  assert.equal(config.routes.length, 5);
  assert.equal(config.buildCommand, "npm run build");
  assert.equal(config.outputDirectory, "dist");
  assert.equal(config.framework, "vite");
});
