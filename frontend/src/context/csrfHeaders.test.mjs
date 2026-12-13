import assert from "node:assert/strict";
import test from "node:test";

import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  buildAuthRequestInit,
  buildCsrfHeaders,
  getCookie,
} from "./csrfHeaders.js";

/**
 * Build a cookie reader that returns a fixed value for the CSRF cookie.
 * Mirrors what the browser would expose via `document.cookie`.
 */
const reader = (value) => (name) => (name === CSRF_COOKIE_NAME ? value : null);

const TOKEN = "csrf-token-value";

// ---------------------------------------------------------------------------
// 1. Cookie reading
// ---------------------------------------------------------------------------

test("getCookie returns the cookie value through the injected reader", () => {
  assert.equal(getCookie(CSRF_COOKIE_NAME, reader(TOKEN)), TOKEN);
});

test("getCookie returns null when the cookie is absent", () => {
  assert.equal(getCookie(CSRF_COOKIE_NAME, reader(null)), null);
});

// ---------------------------------------------------------------------------
// 2. buildCsrfHeaders — the header generation contract
// ---------------------------------------------------------------------------

test("an unsafe method with a readable cookie carries the CSRF header", () => {
  const headers = buildCsrfHeaders({ method: "POST" }, reader(TOKEN));
  assert.equal(headers.get(CSRF_HEADER_NAME), TOKEN);
});

for (const method of ["GET", "HEAD", "OPTIONS"]) {
  test(`${method} does not receive a CSRF header`, () => {
    const headers = buildCsrfHeaders({ method }, reader(TOKEN));
    assert.equal(
      headers.get(CSRF_HEADER_NAME),
      null,
      `${method} is CSRF-exempt and must not send the token`,
    );
  });
}

test("a missing cookie does not fabricate a token", () => {
  const headers = buildCsrfHeaders({ method: "POST" }, reader(null));
  assert.equal(headers.get(CSRF_HEADER_NAME), null);
  assert.equal(headers.has(CSRF_HEADER_NAME), false);
});

test("caller headers are preserved alongside the CSRF header", () => {
  const headers = buildCsrfHeaders(
    { method: "POST", headers: { "Content-Type": "application/json" } },
    reader(TOKEN),
  );
  assert.equal(headers.get("Content-Type"), "application/json");
  assert.equal(headers.get(CSRF_HEADER_NAME), TOKEN);
});

test("the return value is a Headers instance, not a plain object", () => {
  const headers = buildCsrfHeaders({ method: "POST" }, reader(TOKEN));

  // This is the regression guard for the original defect. A plain object or a
  // spread result would fail these checks.
  assert.ok(headers instanceof Headers, "must be a Headers instance");
  assert.equal(typeof headers.get, "function");
  assert.equal(typeof headers.set, "function");
});

test("spreading the result would lose every header (documents the defect)", () => {
  const headers = buildCsrfHeaders(
    { method: "POST", headers: { "Content-Type": "application/json" } },
    reader(TOKEN),
  );

  // The behaviour that caused the bug: Headers entries are not enumerable own
  // properties, so a spread into an object literal silently drops them.
  assert.deepEqual({ ...headers }, {});
  assert.equal("X-CSRF-Token" in { ...headers }, false);

  // The instance itself still holds both headers.
  assert.equal(new Headers(headers).get(CSRF_HEADER_NAME), TOKEN);
});

// ---------------------------------------------------------------------------
// 3. Login / registration request construction at the fetch boundary
// ---------------------------------------------------------------------------

/**
 * Minimal `fetch` stand-in that records the init it was called with, so the
 * assertions run against the actual request construction rather than against
 * the helper in isolation.
 *
 * The callback is awaited *inside* the `try`. That matters: a synchronous
 * `finally` around `return run(calls)` restores the real `fetch` as soon as the
 * callback suspends at its first `await`, so any later `fetch` call inside the
 * callback would silently escape the spy and hit the real network. Awaiting the
 * callback keeps the spy installed for its whole duration and still restores the
 * original in every path, including a rejected callback.
 *
 * @template T
 * @param {(calls: Array<{ url: string, init: RequestInit }>) => Promise<T>} run
 * @returns {Promise<T>}
 */
async function withFetchSpy(run) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = (url, init) => {
    calls.push({ url, init });
    return Promise.resolve(new Response("{}", { status: 200 }));
  };
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = original;
  }
}

/** Read the headers a real fetch would send, whichever HeadersInit form is used. */
const sent = (init) => new Headers(init.headers);

test("login sends both Content-Type and X-CSRF-Token", async () => {
  await withFetchSpy(async (calls) => {
    const init = buildAuthRequestInit(
      { email: "user@verify.test", password: "SecurePassword123!" },
      reader(TOKEN),
    );
    await fetch("https://api.invalid/api/auth/login", init);

    const [{ init: sentInit }] = calls;
    assert.equal(sent(sentInit).get("Content-Type"), "application/json");
    assert.equal(sent(sentInit).get(CSRF_HEADER_NAME), TOKEN);
    assert.equal(sentInit.credentials, "include");
    assert.equal(sentInit.method, "POST");
  });
});

test("registration sends both Content-Type and X-CSRF-Token", async () => {
  await withFetchSpy(async (calls) => {
    const init = buildAuthRequestInit(
      { email: "new@verify.test", password: "SecurePassword123!" },
      reader(TOKEN),
    );
    await fetch("https://api.invalid/api/auth/register", init);

    const [{ init: sentInit }] = calls;
    assert.equal(sent(sentInit).get("Content-Type"), "application/json");
    assert.equal(sent(sentInit).get(CSRF_HEADER_NAME), TOKEN);
    assert.equal(sentInit.credentials, "include");
  });
});

test("login request body is unchanged JSON credentials", async () => {
  const credentials = { email: "user@verify.test", password: "SecurePassword123!" };
  const init = buildAuthRequestInit(credentials, reader(TOKEN));

  assert.deepEqual(JSON.parse(init.body), credentials);
});

test("login without a readable cookie sends Content-Type but no token", async () => {
  await withFetchSpy(async (calls) => {
    const init = buildAuthRequestInit(
      { email: "user@verify.test", password: "SecurePassword123!" },
      reader(null),
    );
    await fetch("https://api.invalid/api/auth/login", init);

    const [{ init: sentInit }] = calls;
    assert.equal(sent(sentInit).get("Content-Type"), "application/json");
    assert.equal(sent(sentInit).get(CSRF_HEADER_NAME), null);
  });
});

test("the Headers instance is passed to fetch directly and survives it", async () => {
  await withFetchSpy(async (calls) => {
    const init = buildAuthRequestInit(
      { email: "user@verify.test", password: "SecurePassword123!" },
      reader(TOKEN),
    );
    // No spreading anywhere in the path from helper to fetch.
    await fetch("https://api.invalid/api/auth/login", init);

    const [{ init: sentInit }] = calls;
    assert.ok(sentInit.headers instanceof Headers);
    assert.equal([...sent(sentInit).keys()].sort().join(","), "content-type,x-csrf-token");
  });
});

// ---------------------------------------------------------------------------
// 4. Call-site guard — the defect lived in AuthContext.tsx, so assert on it
// ---------------------------------------------------------------------------
//
// The tests above exercise the helper. They cannot detect the original bug,
// because the bug was in how AuthContext.tsx *used* the helper: it spread a
// Headers instance into an object literal and passed that to fetch. That is why
// this suite reads the component source and asserts the call sites directly.
//
// This is a static assertion, not a behavioural one — a full behavioural test
// of the provider would need a React renderer and a DOM, neither of which this
// project uses. It is deliberately narrow: it fails if the pattern that caused
// the defect is reintroduced.

const AUTH_CONTEXT_URL = new URL("./AuthContext.tsx", import.meta.url);

async function authContextSource() {
  const { readFile } = await import("node:fs/promises");
  return readFile(AUTH_CONTEXT_URL, "utf8");
}

test("AuthContext never spreads a Headers instance into an object literal", async () => {
  const source = await authContextSource();

  // The exact shape that dropped X-CSRF-Token.
  assert.equal(
    /\.\.\.\s*csrfHeaders\s*\(/.test(source),
    false,
    "spreading csrfHeaders() loses every header: Headers entries are not enumerable",
  );
  assert.equal(
    /\.\.\.\s*buildCsrfHeaders\s*\(/.test(source),
    false,
    "spreading buildCsrfHeaders() loses every header",
  );
  assert.equal(
    /headers:\s*\{[^}]*\.\.\./.test(source),
    false,
    "a spread inside a headers object literal can silently drop Headers entries",
  );
});

test("login and register pass the built init straight to fetch", async () => {
  const source = await authContextSource();

  for (const endpoint of ["login", "register"]) {
    // fetch(`.../api/auth/<endpoint>`, buildAuthRequestInit({ email, password }))
    const call = new RegExp(
      "fetch\\(\\s*`\\$\\{API_BASE_URL\\}/api/auth/" + endpoint +
        "`,\\s*buildAuthRequestInit\\(\\{ email, password \\}\\),?\\s*\\)",
    );
    assert.match(
      source,
      call,
      `${endpoint} must pass buildAuthRequestInit(...) to fetch directly`,
    );
  }
});

// ---------------------------------------------------------------------------
// 5. Harness contract — the spy must be uninstalled in every exit path
// ---------------------------------------------------------------------------
//
// `withFetchSpy` awaits the callback inside its `try`. A synchronous `finally`
// around `return run(calls)` restores the real `fetch` as soon as the callback
// suspends at its first `await`, which would let later calls escape to the
// network. These tests pin that behaviour so the harness cannot regress.

test("global fetch is restored after a successful async callback", async () => {
  const original = globalThis.fetch;
  assert.equal(typeof original, "function");

  const returned = await withFetchSpy(async (calls) => {
    // Suspending here is what exposed the previous defect: with a synchronous
    // finally the real fetch would already be back by this point.
    await Promise.resolve();
    assert.notEqual(globalThis.fetch, original, "spy must still be installed");
    await fetch("https://api.invalid/api/auth/login", { method: "POST" });
    assert.equal(calls.length, 1, "call recorded while the spy was installed");
    return "callback-result";
  });

  assert.equal(returned, "callback-result", "the callback's value is propagated");
  assert.equal(globalThis.fetch, original, "original fetch restored after success");
});

test("global fetch is restored after a failing async callback", async () => {
  const original = globalThis.fetch;
  const boom = new Error("callback failed");

  await assert.rejects(
    withFetchSpy(async () => {
      await Promise.resolve();
      assert.notEqual(globalThis.fetch, original, "spy must still be installed");
      throw boom;
    }),
    /callback failed/,
  );

  assert.equal(globalThis.fetch, original, "original fetch restored after failure");
});

test("the spy stays installed across multiple awaits inside the callback", async () => {
  const original = globalThis.fetch;

  await withFetchSpy(async (calls) => {
    await fetch("https://api.invalid/api/auth/login", { method: "POST" });
    await new Promise((resolve) => setImmediate(resolve));
    // A later tick must still be intercepted, not sent to the real network.
    await fetch("https://api.invalid/api/auth/register", { method: "POST" });
    assert.equal(calls.length, 2);
  });

  assert.equal(globalThis.fetch, original);
});
