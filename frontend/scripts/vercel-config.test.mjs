/**
 * Tests for the Vercel configuration and the derived CSP.
 *
 * These run the real configuration builder with dummy server-side variables, so
 * they assert the exact emitted `routes` — ordering, transform shape, secret
 * handling and header presence — without deploying anything.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// `vercel.mjs` evaluates `buildVercelConfig(process.env)` at module scope and
// throws when configuration is invalid — that fail-closed behaviour is exactly
// what Vercel must see, so it is preserved. Tests therefore satisfy the contract
// before importing, instead of weakening it. ---------------------------------------------------------------------------
const DUMMY_ORIGIN_EARLY = "https://sentinel-api.backend-infra.net";
process.env.SENTINEL_API_ORIGIN = DUMMY_ORIGIN_EARLY;
process.env.SENTINEL_PROXY_SHARED_SECRET = "test-secret-value-not-real-0123456789abcdef";

const { buildVercelConfig } = await import("../vercel.mjs");
import {
  ALLOWED_EXTERNAL_ORIGINS,
  buildContentSecurityPolicy,
  buildCspDirectives,
  FONT_FILE_ORIGIN,
  FONT_STYLESHEET_ORIGIN,
  serializeCsp,
} from "./content-security-policy.mjs";

const DUMMY_ORIGIN = "https://sentinel-api.backend-infra.net";
const DUMMY_SECRET = "test-secret-value-not-real-0123456789abcdef";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(here, "..");

function env(overrides = {}) {
  return {
    SENTINEL_API_ORIGIN: DUMMY_ORIGIN,
    SENTINEL_PROXY_SHARED_SECRET: DUMMY_SECRET,
    ...overrides,
  };
}

function routesFor(config) {
  assert.ok(Array.isArray(config.routes), "config must use the routes format");
  return config.routes;
}

// ---------------------------------------------------------------------------
// CSP
// ---------------------------------------------------------------------------

test("CSP uses connect-src 'self' only", () => {
  const directives = buildCspDirectives();
  assert.deepEqual(directives["connect-src"], ["'self'"]);
});

test("CSP never names the upstream origin", () => {
  const { policy } = buildContentSecurityPolicy();
  assert.ok(!policy.includes("onrender"), "policy must not mention Render");
  assert.ok(!policy.includes("backend-infra.net"), "policy must not name the backend");
  assert.ok(!/https:\/\/(?!fonts\.)/.test(policy), "no external https origin except fonts");
});

test("CSP has no wildcard, unsafe-inline, unsafe-eval or blob:", () => {
  const { policy } = buildContentSecurityPolicy();
  for (const forbidden of ["*", "unsafe-inline", "unsafe-eval", "blob:"]) {
    assert.ok(!policy.includes(forbidden), `policy must not contain ${forbidden}`);
  }
});

test("CSP keeps the Google Fonts allowances and nothing else", () => {
  const directives = buildCspDirectives();
  assert.deepEqual(directives["style-src"], ["'self'", FONT_STYLESHEET_ORIGIN]);
  assert.deepEqual(directives["font-src"], ["'self'", FONT_FILE_ORIGIN]);
  assert.deepEqual([...ALLOWED_EXTERNAL_ORIGINS].sort(), [
    FONT_FILE_ORIGIN,
    FONT_STYLESHEET_ORIGIN,
  ].sort());

  // Every https origin appearing anywhere must be an audited font origin.
  const { policy } = buildContentSecurityPolicy();
  const origins = policy.match(/https:\/\/[^\s;]+/g) ?? [];
  for (const origin of origins) {
    assert.ok(ALLOWED_EXTERNAL_ORIGINS.includes(origin), `unaudited origin: ${origin}`);
  }
});

test("CSP serialisation is deterministic", () => {
  assert.equal(serializeCsp(buildCspDirectives()), serializeCsp(buildCspDirectives()));
});

// ---------------------------------------------------------------------------
// Configuration: failure modes
// ---------------------------------------------------------------------------

test("build fails when the API origin is missing", () => {
  assert.throws(
    () => buildVercelConfig(env({ SENTINEL_API_ORIGIN: undefined })),
    /SENTINEL_API_ORIGIN is not set/,
  );
});

test("build fails when the proxy secret is missing", () => {
  assert.throws(
    () => buildVercelConfig(env({ SENTINEL_PROXY_SHARED_SECRET: undefined })),
    /SENTINEL_PROXY_SHARED_SECRET is not set/,
  );
});

test("build fails on an invalid API origin", () => {
  assert.throws(
    () => buildVercelConfig(env({ SENTINEL_API_ORIGIN: "http://backend.example" })),
    /Refusing to build Vercel configuration/,
  );
});

test("build failure messages never contain the secret", () => {
  try {
    buildVercelConfig(env({ SENTINEL_API_ORIGIN: "http://insecure.example" }));
    assert.fail("expected a throw");
  } catch (error) {
    assert.ok(!error.message.includes(DUMMY_SECRET));
  }
});

// ---------------------------------------------------------------------------
// Configuration: routing
// ---------------------------------------------------------------------------

test("the API proxy rewrite precedes the SPA fallback", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const apiIndex = routes.findIndex((route) => route.dest?.startsWith(DUMMY_ORIGIN));
  const spaIndex = routes.findIndex((route) => route.dest === "/index.html");

  assert.ok(apiIndex >= 0, "an API rewrite must exist");
  assert.ok(spaIndex >= 0, "the SPA fallback must exist");
  assert.ok(apiIndex < spaIndex, "the API rewrite must be applied first");
});

test("the SPA fallback excludes /api/", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const spa = routes.find((route) => route.dest === "/index.html");
  assert.ok(spa, "SPA fallback present");

  const pattern = new RegExp(spa.src);
  assert.equal(pattern.test("/dashboard"), true, "app routes must fall back to index.html");
  assert.equal(pattern.test("/history/42"), true);
  assert.equal(pattern.test("/api/health"), false, "/api must not return the HTML shell");
  assert.equal(pattern.test("/api/nonexistent"), false, "/api 404s must reach the backend");
});

test("the API rewrite targets /api/:path* on the configured origin", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const api = routes.find((route) => route.dest?.startsWith(DUMMY_ORIGIN));
  assert.equal(api.dest, `${DUMMY_ORIGIN}/api/$1`);

  // The source regex must match every API path the client uses.
  const pattern = new RegExp(api.src);
  for (const apiPath of [
    "/api/health",
    "/api/ready",
    "/api/auth/me",
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/logout",
    "/api/analyze",
    "/api/history",
    "/api/history/abc-123",
  ]) {
    assert.equal(pattern.test(apiPath), true, `must proxy ${apiPath}`);
  }
  assert.equal(pattern.test("/dashboard"), false);
});

test("the API rewrite captures the path for forwarding", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const api = routes.find((route) => route.dest?.startsWith(DUMMY_ORIGIN));
  const match = new RegExp(api.src).exec("/api/history/abc-123");
  assert.ok(match, "path must match");
  assert.equal(match[1], "history/abc-123", "capture group forwards the subpath");
});

// ---------------------------------------------------------------------------
// Configuration: secret handling
// ---------------------------------------------------------------------------

test("the proxy transform sets the auth header from a deployment variable", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const api = routes.find((route) => route.dest?.startsWith(DUMMY_ORIGIN));

  const transform = api.transforms.find(
    (entry) => entry.target?.key === "x-sentinel-proxy-auth",
  );
  assert.ok(transform, "proxy auth transform must exist");
  assert.equal(transform.type, "request.headers");
  // `set` overwrites a client-supplied copy rather than appending to it.
  assert.equal(transform.op, "set");
  assert.equal(transform.args, "$SENTINEL_PROXY_SHARED_SECRET");
  assert.deepEqual(transform.env, ["SENTINEL_PROXY_SHARED_SECRET"]);
});

test("the emitted config never contains the secret value", () => {
  const serialised = JSON.stringify(buildVercelConfig(env()));
  assert.ok(!serialised.includes(DUMMY_SECRET), "secret must not appear in the config");
  assert.ok(serialised.includes("$SENTINEL_PROXY_SHARED_SECRET"), "only the placeholder");
});

test("the rewrite opts out of origin cache control", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const api = routes.find((route) => route.dest?.startsWith(DUMMY_ORIGIN));
  assert.equal(api.respectOriginCacheControl, false);
});

// ---------------------------------------------------------------------------
// Configuration: headers
// ---------------------------------------------------------------------------

/** Collect response headers a route sets, as a plain object. */
function responseHeaders(route) {
  const out = {};
  for (const transform of route.transforms ?? []) {
    if (transform.type === "response.headers" && transform.op === "set") {
      out[transform.target.key] = transform.args;
    }
  }
  return out;
}

test("all five original security headers are preserved", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const global = routes.find((route) => route.src === "^/(.*)$");
  assert.ok(global, "a catch-all header route must exist");

  const headers = responseHeaders(global);
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.equal(
    headers["Permissions-Policy"],
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  assert.equal(
    headers["Strict-Transport-Security"],
    "max-age=31536000; includeSubDomains",
  );
  assert.ok(headers["Content-Security-Policy"]?.includes("connect-src 'self'"));
});

test("API routes carry no-store cache directives", () => {
  const routes = routesFor(buildVercelConfig(env()));
  const apiHeaders = routes.filter((route) => route.src?.includes("api"));
  const withNoStore = apiHeaders
    .map(responseHeaders)
    .find((headers) => headers["Cache-Control"] === "private, no-store");

  assert.ok(withNoStore, "an /api/* header rule must set no-store");
  assert.equal(withNoStore["CDN-Cache-Control"], "no-store");
  assert.equal(withNoStore["Vercel-CDN-Cache-Control"], "no-store");
  assert.equal(withNoStore["x-vercel-enable-rewrite-caching"], "0");
});

test("no route emits a public cache directive", () => {
  const serialised = JSON.stringify(buildVercelConfig(env()));
  assert.ok(!serialised.includes("public,"), "no public cache directive");
  assert.ok(!serialised.includes("\"public\""), "no public cache directive");
});

// ---------------------------------------------------------------------------
// Repository invariants
// ---------------------------------------------------------------------------

test("vercel.json is gone so only one configuration file exists", async () => {
  let exists = true;
  try {
    await readFile(path.join(frontendRoot, "vercel.json"));
  } catch {
    exists = false;
  }
  assert.equal(exists, false, "vercel.json must not coexist with vercel.mjs");
});
