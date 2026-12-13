/**
 * SENTINEL AI — tests for the derived Content-Security-Policy.
 *
 * These tests are independent of the build: they exercise the policy module and
 * the Vercel configuration directly, make no network requests, and use a dummy
 * (non-reserved) HTTPS hostname so nothing here can be mistaken for the real
 * backend origin.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  ALLOWED_EXTERNAL_ORIGINS,
  buildContentSecurityPolicy,
  buildCspDirectives,
  resolveApiOrigin,
  serializeCsp,
  FONT_FILE_ORIGIN,
  FONT_STYLESHEET_ORIGIN,
} from "./content-security-policy.mjs";

/** Dummy origin. Deliberately not a reserved TLD and not a real provider host. */
const API_ORIGIN = "https://sentinel-api.backend-infra.net";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(here, "..");

/** Parse a serialised policy into a name -> source-list map. */
function parsePolicy(policy) {
  const directives = new Map();
  for (const part of policy.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...sources] = trimmed.split(/\s+/);
    directives.set(name, sources);
  }
  return directives;
}

// ---------------------------------------------------------------------------
// 1. The validated origin is the only network destination
// ---------------------------------------------------------------------------

test("a valid HTTPS API origin produces exactly that origin in connect-src", () => {
  const { apiOrigin, policy } = buildContentSecurityPolicy(API_ORIGIN);

  assert.equal(apiOrigin, API_ORIGIN);

  const directives = parsePolicy(policy);
  assert.deepEqual(directives.get("connect-src"), ["'self'", API_ORIGIN]);

  // The origin must appear verbatim, not as a pattern.
  assert.ok(
    policy.includes(`connect-src 'self' ${API_ORIGIN};`),
    "connect-src must list the exact origin",
  );
});

test("the API origin is canonicalised, never echoed from raw input", () => {
  // Default port and mixed case are normalised by URL parsing.
  const { apiOrigin } = buildContentSecurityPolicy(
    "https://SENTINEL-API.Backend-Infra.net:443",
  );
  assert.equal(apiOrigin, API_ORIGIN);

  // A trailing slash is rejected by the validator rather than silently stripped,
  // so the directive can never contain a normalised-but-different value.
  assert.throws(
    () => buildContentSecurityPolicy(`${API_ORIGIN}/`),
    /Refusing to build Content-Security-Policy/,
  );
});

test("a different valid origin produces a different connect-src", () => {
  // Guards against the origin being hard-coded somewhere in the pipeline.
  const other = "https://api.some-other-backend.net";
  const { policy } = buildContentSecurityPolicy(other);
  const directives = parsePolicy(policy);

  assert.deepEqual(directives.get("connect-src"), ["'self'", other]);
  assert.ok(!policy.includes("sentinel-api.backend-infra.net"));
});

// ---------------------------------------------------------------------------
// 2. No broad permissions anywhere in the policy
// ---------------------------------------------------------------------------

test("the policy contains no wildcard or scheme-wide source", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  // `data:` and `blob:` are audited non-network schemes and are allowed only for
  // images (GlassSurface SVG, Markdown export). Any other bare scheme source —
  // notably `https:` or `http:` — would permit every host on that scheme and is
  // forbidden.
  const allowedSchemeSources = new Map([["img-src", ["data:", "blob:"]]]);

  for (const [name, sources] of directives) {
    for (const source of sources) {
      assert.notEqual(source, "*", `${name} must not allow *`);
      assert.ok(
        !source.includes("*"),
        `${name} must not contain a wildcard (${source})`,
      );

      if (/^[a-z][a-z0-9+.-]*:$/i.test(source)) {
        const permitted = allowedSchemeSources.get(name) ?? [];
        assert.ok(
          permitted.includes(source),
          `${name} must not allow the whole scheme (${source})`,
        );
      }
    }
  }
});

test("onrender.com and other provider-wide allowances never appear", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);

  assert.ok(!policy.includes("onrender.com"), "no Render-wide allowance");
  assert.ok(!policy.includes("*.onrender.com"));
  assert.ok(!policy.includes("https://*"));
  assert.doesNotMatch(policy, /\bhttps:\s/);
  assert.doesNotMatch(policy, /\bhttps:$/m);
});

test("only the audited third-party origins are allowed", () => {
  const { apiOrigin, policy } = buildContentSecurityPolicy(API_ORIGIN);

  const external = new Set();
  for (const sources of parsePolicy(policy).values()) {
    for (const source of sources) {
      if (source.startsWith("https://")) external.add(source);
    }
  }

  // Exactly: the API origin, the Fonts CSS host, the Fonts file host.
  assert.deepEqual(
    [...external].sort(),
    [apiOrigin, FONT_FILE_ORIGIN, FONT_STYLESHEET_ORIGIN].sort(),
  );
  assert.deepEqual(
    [...ALLOWED_EXTERNAL_ORIGINS].sort(),
    [FONT_FILE_ORIGIN, FONT_STYLESHEET_ORIGIN].sort(),
  );
});

// ---------------------------------------------------------------------------
// 3. Fail-closed behaviour
// ---------------------------------------------------------------------------

test("a missing API origin fails closed", () => {
  for (const value of [undefined, null, "", "   "]) {
    assert.throws(
      () => buildContentSecurityPolicy(value),
      /Refusing to build Content-Security-Policy/,
      JSON.stringify(value),
    );
  }
});

test("invalid API origins fail closed", () => {
  const rejected = {
    "plain http": "http://api.backend-infra.net",
    "placeholder": "https://your-render-backend-url.onrender.com",
    "loopback ipv4": "http://127.0.0.1:8000",
    "loopback name": "https://localhost",
    "with path": "https://api.backend-infra.net/backend",
    "with credentials": "https://user:pass@api.backend-infra.net",
    "with query": "https://api.backend-infra.net?token=abc",
    "with fragment": "https://api.backend-infra.net#frag",
    "not a url": "not-a-url",
    "bare host": "api.backend-infra.net",
  };

  for (const [label, value] of Object.entries(rejected)) {
    assert.throws(
      () => buildContentSecurityPolicy(value),
      /Refusing to build Content-Security-Policy/,
      label,
    );
  }
});

test("rejections are delegated to the shared validator, not re-implemented", () => {
  // The error text is the validator's own message, prefixed by this module.
  // That is what proves the policy cannot drift from the build guard.
  assert.throws(
    () => buildContentSecurityPolicy("https://api.backend-infra.net/path"),
    /VITE_API_BASE_URL/,
  );
  assert.throws(
    () => buildContentSecurityPolicy("http://api.backend-infra.net"),
    (err) => /not https|https/i.test(err.message),
  );
});

test("a rejected origin never leaks into a partial policy", () => {
  // Fail closed means: throw, do not return a weaker policy.
  let policy;
  try {
    policy = buildContentSecurityPolicy("https://api.backend-infra.net/evil");
  } catch {
    policy = undefined;
  }
  assert.equal(policy, undefined);
});

// ---------------------------------------------------------------------------
// 4. Scripts: no inline, no eval — in any script directive
// ---------------------------------------------------------------------------

test("script directives never permit unsafe-inline or unsafe-eval", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  for (const name of ["script-src", "script-src-attr", "script-src-elem"]) {
    const sources = directives.get(name);
    assert.ok(sources, `${name} must be present`);
    assert.ok(!sources.includes("'unsafe-inline'"), `${name} must not allow inline`);
    assert.ok(!sources.includes("'unsafe-eval'"), `${name} must not allow eval`);
    assert.ok(!sources.includes("'unsafe-hashes'"), `${name} must not allow hashes`);
  }

  // The script directives are same-origin only.
  assert.deepEqual(directives.get("script-src"), ["'self'"]);
  assert.deepEqual(directives.get("script-src-elem"), ["'self'"]);
  assert.deepEqual(directives.get("script-src-attr"), ["'none'"]);
});

test("default-src does not quietly permit inline script", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  assert.deepEqual(directives.get("default-src"), ["'self'"]);
  assert.ok(!directives.has("unsafe-inline"));
});

// ---------------------------------------------------------------------------
// 5. Styles: attribute-only relaxation for React / Framer Motion
// ---------------------------------------------------------------------------

test("inline style attributes are permitted while inline stylesheets are not", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  // React and Framer Motion render `style={{...}}` attributes in RiskGauge,
  // ThreatRadar, Toast and GlassSurface; those need unsafe-inline on the
  // *attribute* directive only.
  assert.deepEqual(directives.get("style-src-attr"), ["'unsafe-inline'"]);

  // A <style> block injected by an attacker must still be refused.
  assert.ok(!directives.get("style-src").includes("'unsafe-inline'"));
  assert.ok(!directives.get("style-src").includes("'unsafe-hashes'"));
  assert.deepEqual(directives.get("style-src"), ["'self'", FONT_STYLESHEET_ORIGIN]);
});

test("the style relaxation does not extend to scripts", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  // Explicit cross-check: exactly one directive carries 'unsafe-inline'.
  const relaxed = [...directives].filter(([, sources]) =>
    sources.includes("'unsafe-inline'"),
  );
  assert.equal(relaxed.length, 1);
  assert.equal(relaxed[0][0], "style-src-attr");
});

// ---------------------------------------------------------------------------
// 6. Fonts, images and the rest of the audited policy
// ---------------------------------------------------------------------------

test("Google Fonts CSS and font files remain permitted", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  assert.ok(directives.get("style-src").includes(FONT_STYLESHEET_ORIGIN));
  assert.deepEqual(directives.get("font-src"), ["'self'", FONT_FILE_ORIGIN]);
  assert.equal(FONT_STYLESHEET_ORIGIN, "https://fonts.googleapis.com");
  assert.equal(FONT_FILE_ORIGIN, "https://fonts.gstatic.com");
});

test("images allow data: and blob: for the audited SVG and export paths", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  // data: -> GlassSurface displacement map; blob: -> Markdown export download.
  assert.deepEqual(directives.get("img-src"), ["'self'", "data:", "blob:"]);

  // Those schemes must not leak into any other fetch directive.
  for (const name of ["script-src", "connect-src", "object-src", "frame-src"]) {
    const sources = directives.get(name) ?? [];
    assert.ok(!sources.includes("data:"), `${name} must not allow data:`);
    assert.ok(!sources.includes("blob:"), `${name} must not allow blob:`);
  }
});

test("hardening directives are present and restrictive", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  assert.deepEqual(directives.get("object-src"), ["'none'"]);
  assert.deepEqual(directives.get("base-uri"), ["'self'"]);
  assert.deepEqual(directives.get("form-action"), ["'self'"]);
  assert.deepEqual(directives.get("frame-ancestors"), ["'none'"]);
});

test("serialisation is deterministic", () => {
  const a = serializeCsp(buildCspDirectives(API_ORIGIN));
  const b = serializeCsp(buildCspDirectives(API_ORIGIN));
  const c = buildContentSecurityPolicy(API_ORIGIN).policy;
  assert.equal(a, b);
  assert.equal(a, c);
  // Directive order is fixed, so the header is stable across builds.
  assert.ok(a.startsWith("default-src 'self';"));
  assert.ok(a.indexOf("script-src ") < a.indexOf("style-src "));
});

test("buildCspDirectives refuses a non-https origin even if called directly", () => {
  for (const bad of ["http://api.backend-infra.net", "", "api.backend-infra.net"]) {
    assert.throws(() => buildCspDirectives(bad), /https API origin/);
  }
});

test("resolveApiOrigin returns a canonical origin string", () => {
  assert.equal(resolveApiOrigin(API_ORIGIN), API_ORIGIN);
  assert.equal(
    resolveApiOrigin("  https://sentinel-api.backend-infra.net  "),
    API_ORIGIN,
  );
});

// ---------------------------------------------------------------------------
// 7. Vercel configuration: migration completeness and header delivery
// ---------------------------------------------------------------------------

/** Import vercel.mjs with a clean module cache and a controlled environment. */
async function loadVercelConfig(env = {}) {
  const previous = process.env.VITE_API_BASE_URL;
  if (env.VITE_API_BASE_URL === undefined) delete process.env.VITE_API_BASE_URL;
  else process.env.VITE_API_BASE_URL = env.VITE_API_BASE_URL;

  const url = new URL("./../vercel.mjs", import.meta.url);
  url.search = `?t=${Date.now()}-${Math.random()}`;

  try {
    return await import(url.href);
  } finally {
    if (previous === undefined) delete process.env.VITE_API_BASE_URL;
    else process.env.VITE_API_BASE_URL = previous;
  }
}

test("vercel config preserves build command, framework, output dir and rewrite", async () => {
  const { config } = await loadVercelConfig({ VITE_API_BASE_URL: API_ORIGIN });

  assert.equal(config.buildCommand, "npm run build");
  assert.equal(config.framework, "vite");
  assert.equal(config.outputDirectory, "dist");
  assert.deepEqual(config.rewrites, [
    { source: "/(.*)", destination: "/index.html" },
  ]);
});

test("the CSP is delivered as a response header, not a meta tag", async () => {
  const { config } = await loadVercelConfig({ VITE_API_BASE_URL: API_ORIGIN });

  const rule = config.headers.find((entry) => entry.source === "/(.*)");
  assert.ok(rule, "a catch-all header rule must exist");

  const csp = rule.headers.find((h) => h.key === "Content-Security-Policy");
  assert.ok(csp, "Content-Security-Policy must be a header");
  assert.ok(csp.value.includes("frame-ancestors 'none'"));

  // frame-ancestors is ignored in <meta>, so it must not be the delivery path.
  const html = await readFile(path.join(frontendRoot, "index.html"), "utf8");
  assert.ok(
    !/http-equiv=["']Content-Security-Policy["']/i.test(html),
    "the policy must not be delivered via meta http-equiv",
  );
});

test("all pre-existing security headers are retained", async () => {
  const { config } = await loadVercelConfig({ VITE_API_BASE_URL: API_ORIGIN });
  const rule = config.headers.find((entry) => entry.source === "/(.*)");
  const byKey = new Map(rule.headers.map((h) => [h.key, h.value]));

  assert.equal(byKey.get("X-Content-Type-Options"), "nosniff");
  assert.equal(byKey.get("X-Frame-Options"), "DENY");
  assert.equal(byKey.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(
    byKey.get("Permissions-Policy"),
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  assert.equal(
    byKey.get("Strict-Transport-Security"),
    "max-age=31536000; includeSubDomains",
  );

  // The task excludes COOP/CORP: their absence must be deliberate, not accidental.
  assert.ok(!byKey.has("Cross-Origin-Opener-Policy"));
  assert.ok(!byKey.has("Cross-Origin-Resource-Policy"));
});

test("only one Vercel config file exists, and the JSON one is gone", () => {
  assert.ok(
    !existsSync(path.join(frontendRoot, "vercel.json")),
    "vercel.json must be removed after migrating to vercel.mjs",
  );
  assert.ok(existsSync(path.join(frontendRoot, "vercel.mjs")));
});

test("the obsolete static env block is not reintroduced", async () => {
  const { config } = await loadVercelConfig({ VITE_API_BASE_URL: API_ORIGIN });
  assert.equal(config.env, undefined, "vercel env must stay in Project Settings");

  // Assert on the emitted configuration, not on the file's prose: the module's
  // comments explain that the reference was removed and must not trip the check.
  const serialised = JSON.stringify(config);
  assert.ok(!/@vite_api_base_url/.test(serialised));
  assert.ok(!/"env"/.test(serialised));
});

test("the Vercel config fails closed when the origin is unusable", async () => {
  for (const value of [undefined, "http://api.backend-infra.net", "https://localhost"]) {
    await assert.rejects(
      () => loadVercelConfig({ VITE_API_BASE_URL: value }),
      /Refusing to build Content-Security-Policy/,
      String(value),
    );
  }
});
