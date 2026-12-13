/**
 * Tests for same-origin CSRF header construction.
 *
 * The cookie reader is injected, so no DOM is needed and no test depends on
 * browser state.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  API_PATHS,
  buildAuthRequestInit,
  buildCsrfHeaders,
  buildSameOriginRequestInit,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  getCookie,
  readDocumentCookie,
} from "./csrfHeaders.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(here, "..");

/** A reader that returns a fixed map of cookies. */
const readerWith = (cookies) => (name) => cookies[name] ?? null;

test("API paths are all relative /api/* paths", () => {
  const staticPaths = [
    API_PATHS.health,
    API_PATHS.ready,
    API_PATHS.me,
    API_PATHS.login,
    API_PATHS.register,
    API_PATHS.logout,
    API_PATHS.analyze,
    API_PATHS.history,
    API_PATHS.historyItem("abc"),
  ];
  for (const value of staticPaths) {
    assert.ok(value.startsWith("/api/"), `${value} must be a relative /api path`);
    assert.ok(!/^https?:/i.test(value), `${value} must not be absolute`);
    assert.ok(!value.includes("//"), `${value} must not contain a double slash`);
  }
});

test("historyItem encodes the id so it cannot escape the path", () => {
  assert.equal(API_PATHS.historyItem("a b"), "/api/history/a%20b");
  assert.equal(API_PATHS.historyItem("../auth/me"), "/api/history/..%2Fauth%2Fme");
  assert.ok(!API_PATHS.historyItem("../auth/me").startsWith("//"));
});

test("readDocumentCookie is injectable and returns null when absent", () => {
  assert.equal(getCookie("missing", readerWith({})), null);
  assert.equal(getCookie("present", readerWith({ present: "v" })), "v");
});

test("unsafe methods carry X-CSRF-Token from the cookie", () => {
  const read = readerWith({ [CSRF_COOKIE_NAME]: "token-123" });
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const headers = buildCsrfHeaders({ method, headers: { "Content-Type": "application/json" } }, read);
    assert.equal(headers.get(CSRF_HEADER_NAME), "token-123", method);
    // Caller headers survive.
    assert.equal(headers.get("Content-Type"), "application/json", method);
  }
});

test("safe methods do not carry the token", () => {
  const read = readerWith({ [CSRF_COOKIE_NAME]: "token-123" });
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    const headers = buildCsrfHeaders({ method }, read);
    assert.equal(headers.get(CSRF_HEADER_NAME), null, method);
  }
});

test("no token is fabricated when the cookie is unreadable", () => {
  const headers = buildCsrfHeaders({ method: "POST" }, readerWith({}));
  assert.equal(headers.get(CSRF_HEADER_NAME), null);
});

test("method matching is case-insensitive", () => {
  const read = readerWith({ [CSRF_COOKIE_NAME]: "t" });
  assert.equal(buildCsrfHeaders({ method: "post" }, read).get(CSRF_HEADER_NAME), "t");
  assert.equal(buildCsrfHeaders({ method: "get" }, read).get(CSRF_HEADER_NAME), null);
});

test("buildAuthRequestInit keeps Content-Type and the CSRF token together", () => {
  const read = readerWith({ [CSRF_COOKIE_NAME]: "token-abc" });
  const init = buildAuthRequestInit({ email: "e@example.com", password: "pw" }, read);

  assert.equal(init.method, "POST");
  assert.equal(init.credentials, "include");
  // The critical regression: the Headers instance must reach fetch unflattened,
  // so both headers are present on the very object passed to fetch.
  assert.ok(init.headers instanceof Headers);
  assert.equal(init.headers.get(CSRF_HEADER_NAME), "token-abc");
  assert.equal(init.headers.get("Content-Type"), "application/json");
  assert.equal(init.body, JSON.stringify({ email: "e@example.com", password: "pw" }));
});

test("spreading a Headers instance is what loses the token (regression guard)", () => {
  const read = readerWith({ [CSRF_COOKIE_NAME]: "token-abc" });
  const init = buildAuthRequestInit({ email: "e", password: "p" }, read);

  // The old bug: `{ ...headers }` yields an empty object.
  assert.deepEqual({ ...init.headers }, {});

  // The correct path preserves it.
  assert.equal(new Headers(init.headers).get(CSRF_HEADER_NAME), "token-abc");
});

test("buildSameOriginRequestInit omits a body for bodiless methods", () => {
  const init = buildSameOriginRequestInit({ method: "POST" }, readerWith({}));
  assert.equal(init.body, undefined);
  assert.equal(init.headers.get("Content-Type"), null);
  assert.equal(init.credentials, "include");
});

test("buildSameOriginRequestInit JSON-encodes a supplied body", () => {
  const init = buildSameOriginRequestInit(
    { method: "POST", body: { a: 1 } },
    readerWith({ [CSRF_COOKIE_NAME]: "t" }),
  );
  assert.equal(init.body, '{"a":1}');
  assert.equal(init.headers.get("Content-Type"), "application/json");
  assert.equal(init.headers.get(CSRF_HEADER_NAME), "t");
});

test("the complete helper-to-fetch path reaches fetch unflattened", async () => {
  // Stand in for fetch and assert on exactly what it receives.
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url, init });
    return { ok: true, json: async () => ({}) };
  };

  const read = readerWith({ [CSRF_COOKIE_NAME]: "end-to-end" });
  const init = buildAuthRequestInit({ email: "e", password: "p" }, read);
  await fakeFetch(API_PATHS.login, init);

  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "/api/auth/login");
  const received = seen[0].init.headers;
  // Support both a Headers instance and a plain record, as fetch does.
  const value =
    received instanceof Headers
      ? received.get(CSRF_HEADER_NAME)
      : received[CSRF_HEADER_NAME] ?? received["x-csrf-token"];
  assert.equal(value, "end-to-end");
});

test("readDocumentCookie parses a real document.cookie string", () => {
  const saved = globalThis.document;
  try {
    globalThis.document = { cookie: "a=1; sentinel_csrf=tok%20en; b=2" };
    assert.equal(readDocumentCookie("sentinel_csrf"), "tok en");
    assert.equal(readDocumentCookie("absent"), null);
  } finally {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  }
});

test("no source file embeds a backend URL or reads VITE_API_BASE_URL", async () => {
  const files = [
    "context/AuthContext.tsx",
    "context/csrfHeaders.js",
    "hooks/usePhishingScanner.ts",
    "components/Header.tsx",
  ];
  for (const relative of files) {
    const source = await readFile(path.join(srcRoot, relative), "utf8");
    assert.ok(!source.includes("VITE_API_BASE_URL"), `${relative} must not read VITE_API_BASE_URL`);
    assert.ok(!/https?:\/\/[^\s"'`]*onrender/i.test(source), `${relative} must not embed a backend URL`);
    assert.ok(!source.includes("127.0.0.1:8000"), `${relative} must not hardcode a backend`);
  }
});

test("every authenticated call site uses a relative API path", async () => {
  const authContext = await readFile(path.join(srcRoot, "context/AuthContext.tsx"), "utf8");
  // No template interpolation building an absolute URL.
  assert.ok(!/\$\{[^}]*\}\/api\//.test(authContext), "call sites must not interpolate a base URL");
  assert.ok(authContext.includes("API_PATHS.login"));
  assert.ok(authContext.includes("API_PATHS.register"));
  assert.ok(authContext.includes("API_PATHS.logout"));
  assert.ok(authContext.includes("API_PATHS.me"));
  assert.ok(authContext.includes("API_PATHS.health"));
});
