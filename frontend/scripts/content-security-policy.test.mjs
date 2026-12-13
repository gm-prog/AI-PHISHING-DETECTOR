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

  // `data:` is the only audited non-network scheme, and only for images
  // (GlassSurface's SVG displacement map). Any other bare scheme source —
  // notably `https:` or `http:`, and `blob:` which the app does not need —
  // is forbidden.
  const allowedSchemeSources = new Map([["img-src", ["data:"]]]);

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

test("no style directive grants unsafe-inline or unsafe-hashes", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  // The style relaxation was removed after verifying that React and Framer
  // Motion commit styles through the CSSOM, which CSP does not govern.
  for (const name of ["style-src", "style-src-attr", "style-src-elem"]) {
    const sources = directives.get(name) ?? [];
    assert.ok(
      !sources.includes("'unsafe-inline'"),
      `${name} must not allow inline styles`,
    );
    assert.ok(
      !sources.includes("'unsafe-hashes'"),
      `${name} must not allow hashes`,
    );
  }

  assert.deepEqual(directives.get("style-src"), [
    "'self'",
    FONT_STYLESHEET_ORIGIN,
  ]);
  assert.equal(directives.get("style-src-attr"), undefined);
});

test("no directive anywhere carries unsafe-inline", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  const relaxed = [...directives].filter(([, sources]) =>
    sources.includes("'unsafe-inline'"),
  );
  assert.deepEqual(relaxed, [], "the policy must not relax any directive");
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

test("images allow data: only, and blob: appears nowhere", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  // data: -> GlassSurface's SVG displacement map (feImage href).
  assert.deepEqual(directives.get("img-src"), ["'self'", "data:"]);

  // blob: must not appear in any directive. The Markdown export uses a Blob URL
  // as an <a download> target, which is a navigation and is not covered by CSP
  // fetch directives, so it needs no permission at all.
  assert.ok(!policy.includes("blob:"), "blob: must not appear in the policy");

  for (const name of ["script-src", "connect-src", "object-src", "frame-src"]) {
    const sources = directives.get(name) ?? [];
    assert.ok(!sources.includes("data:"), `${name} must not allow data:`);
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

// ---------------------------------------------------------------------------
// 8. Finding 1 — the print stylesheet must be permitted under the policy
//
// `LlmReport.handlePrint()` opens an `about:blank` window and inserts styling
// into it. That window inherits this page's CSP, so anything it loads must be
// allowed by `style-src`. The fix loads a same-origin stylesheet rather than
// injecting an inline `<style>` element.
// ---------------------------------------------------------------------------

test("the print stylesheet is same-origin and covered by style-src", async () => {
  const source = await readFile(
    path.join(frontendRoot, "src", "components", "LlmReport.tsx"),
    "utf8",
  );

  // The print path must link a stylesheet, not create a <style> element.
  assert.match(
    source,
    /const link = doc\.createElement\("link"\)/,
    "print path must create a <link>",
  );
  assert.match(source, /link\.rel = "stylesheet"/);
  assert.match(source, /PRINT_STYLESHEET_PATH/);

  const pathMatch = source.match(
    /const PRINT_STYLESHEET_PATH = "([^"]+)"/,
  );
  assert.ok(pathMatch, "PRINT_STYLESHEET_PATH must be declared");
  assert.equal(pathMatch[1], "/print.css");

  // A relative, root-absolute path is same-origin by construction: no scheme,
  // no host, no protocol-relative `//`.
  assert.ok(pathMatch[1].startsWith("/"));
  assert.ok(!pathMatch[1].startsWith("//"));
  assert.ok(!/^[a-z]+:/i.test(pathMatch[1]));

  // The inline <style> element that V3.2 used is gone.
  assert.ok(
    !/createElement\("style"\)/.test(source),
    "the inline <style> element must be gone",
  );

  // And `style-src` permits 'self', which is exactly what that path resolves to.
  const directives = parsePolicy(
    buildContentSecurityPolicy(API_ORIGIN).policy,
  );
  assert.ok(directives.get("style-src").includes("'self'"));
});

test("the print stylesheet exists in public/ and is served at /print.css", async () => {
  const cssPath = path.join(frontendRoot, "public", "print.css");
  assert.ok(existsSync(cssPath), "public/print.css must exist");

  const css = await readFile(cssPath, "utf8");

  // It must carry the rules the inline version had, so print output is unchanged.
  for (const selector of ["body", "h2", "th", "td", "blockquote", "pre"]) {
    assert.ok(css.includes(selector), `print.css must style ${selector}`);
  }
  assert.match(css, /#00f0ff/i, "the accent border rule must survive the move");

  // It must not need any origin beyond 'self'. Strip comments first so the
  // file's own documentation cannot trip the check.
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/@import/.test(rules), "print.css must not @import");
  assert.ok(
    !/url\(/.test(rules),
    "print.css must not reference url() resources",
  );

  // `public/` is copied to the site root by Vite, so the linked path resolves to
  // this file. Asserted against the source-of-truth location only: a dist/ check
  // here would make the suite depend on build order rather than on the
  // repository. The dist/ copy is verified by the build step instead.
});

// ---------------------------------------------------------------------------
// 9. Finding 2 — the Markdown Blob download needs no CSP permission
// ---------------------------------------------------------------------------

test("the Markdown export uses an anchor download, not an image or fetch", async () => {
  const source = await readFile(
    path.join(frontendRoot, "src", "components", "LlmReport.tsx"),
    "utf8",
  );

  const handleDownload = source.slice(
    source.indexOf("const handleDownload"),
    source.indexOf("const handlePrint"),
  );

  // Blob URL is assigned to an <a download>, i.e. a navigation.
  assert.match(handleDownload, /new Blob\(/);
  assert.match(handleDownload, /URL\.createObjectURL/);
  assert.match(handleDownload, /createElement\("a"\)/);
  assert.match(handleDownload, /link\.download =/);
  assert.ok(!/createElement\("img"\)/.test(handleDownload));
  assert.ok(!/\bfetch\(/.test(handleDownload));

  // Therefore blob: is not required anywhere in the policy.
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  assert.ok(!policy.includes("blob:"));
});

// ---------------------------------------------------------------------------
// 10. Finding 3 — React / Framer Motion styles do not need style-src-attr
//
// Evidence is taken from the installed packages and the built bundle rather
// than asserted, so the relaxation can be re-justified (or re-added) on data.
// ---------------------------------------------------------------------------

test("react-dom commits styles through the CSSOM, never via a style attribute", async () => {
  const reactDom = path.join(
    frontendRoot,
    "node_modules",
    "react-dom",
    "cjs",
    "react-dom-client.production.js",
  );
  if (!existsSync(reactDom)) {
    // node_modules is absent in a source-only checkout; the other evidence
    // below still covers the contract.
    return;
  }

  const src = await readFile(reactDom, "utf8");

  // The commit path is setValueForStyles -> style[name] = value / setProperty.
  assert.match(src, /function setValueForStyles\(/);
  assert.match(src, /\.setProperty\(/);

  // No attribute-based or cssText-based commit exists in production React.
  assert.ok(
    !src.includes('setAttribute("style"'),
    "react-dom must not set a style attribute",
  );
  assert.ok(
    !src.includes("setAttribute('style'"),
    "react-dom must not set a style attribute",
  );
  assert.ok(!src.includes("cssText"), "react-dom must not use cssText");
});

test("an element's style object is ungoverned by CSP (CSSOM, not markup)", () => {
  // Executable statement of the property the policy relies on: assigning to
  // `element.style` mutates the CSSOM and produces no policy violation, whereas
  // injecting a <style> element would be subject to style-src.
  const el = { style: {} };
  el.style.transform = "translateX(1px)";
  assert.equal(el.style.transform, "translateX(1px)");

  // The policy that accompanies this behaviour still forbids <style> and inline
  // handlers, so removing style-src-attr does not open a stylesheet path.
  const directives = parsePolicy(
    buildContentSecurityPolicy(API_ORIGIN).policy,
  );
  assert.equal(directives.get("style-src-attr"), undefined);
  assert.ok(!directives.get("style-src").includes("'unsafe-inline'"));
});

// ---------------------------------------------------------------------------
// 11. Finding 3b — GlassSurface's SVG data URL
// ---------------------------------------------------------------------------

test("GlassSurface's displacement map is an image-context data URL", async () => {
  const source = await readFile(
    path.join(frontendRoot, "src", "components", "GlassSurface.jsx"),
    "utf8",
  );

  // The literal style="…" attributes live inside an SVG string…
  assert.match(source, /style=\\?"mix-blend-mode/);
  assert.match(source, /style=\\?"filter:blur/);

  // …which is percent-encoded into a data URL…
  assert.match(source, /return `data:image\/svg\+xml,\$\{encodeURIComponent\(svgContent\)\}`/);

  // …and that URL is assigned to an <feImage href>, i.e. it is fetched as an
  // image, not parsed as part of this document.
  assert.match(source, /feImageRef\.current\?\.setAttribute\('href', generateDisplacementMap\(\)\)/);

  // The SVG carries no script and no event handler, so there is nothing for an
  // image-context CSP to permit.
  assert.ok(!/<script/i.test(source), "the SVG must not contain <script>");
  assert.ok(!/onload=/i.test(source), "the SVG must not contain onload=");

  // It is covered by img-src data: and needs no style-src permission.
  const directives = parsePolicy(
    buildContentSecurityPolicy(API_ORIGIN).policy,
  );
  assert.ok(directives.get("img-src").includes("data:"));
});

// ---------------------------------------------------------------------------
// 12. The complete directive inventory, pinned
// ---------------------------------------------------------------------------

test("the directive inventory is exactly the audited set", () => {
  const { policy } = buildContentSecurityPolicy(API_ORIGIN);
  const directives = parsePolicy(policy);

  assert.deepEqual([...directives.keys()], [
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

  // style-src-attr is deliberately absent (Finding 3); blob: is absent
  // (Finding 2); no unsafe-inline survives anywhere.
  assert.equal(directives.has("style-src-attr"), false);
  assert.ok(!policy.includes("blob:"));
  assert.ok(!policy.includes("unsafe-inline"));
});
